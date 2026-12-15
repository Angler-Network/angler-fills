import "server-only";
import { z } from "zod";
import type { AppConfig } from "@/lib/config/config";
import { FIXTURES_DIR } from "@/lib/config/fixtures-dir";
import { HTTP_INTERNAL_SERVER_ERROR, HTTP_TOO_MANY_REQUESTS } from "@/lib/shared/http-status";
import { MS_PER_SECOND } from "@/lib/shared/time";
import { TtlCache } from "@/lib/shared/async/ttl-cache";
import type { NetworkFeeRead, TokenChange } from "./network-fee-read";
import { RpcGate } from "../rpc-gate";
import { type TransactionFacts, transactionFacts } from "./transaction-facts";
import { readTransactionFixture } from "./transaction-fixtures";
import { MAX_SUPPORTED_TRANSACTION_VERSION } from "./transaction-version";

const answerSchema = z.object({
  result: z.object({ meta: z.object({ fee: z.number().int().nonnegative() }).nullable() }).nullable(),
});

const tokenBalance = z.object({
  mint: z.string(),
  owner: z.string().optional(),
  uiTokenAmount: z.object({ amount: z.string().regex(/^\d+$/), decimals: z.number().int().nonnegative() }),
});

// Parsed apart from the fee: one malformed balance entry must not lose the fee.
const balancesSchema = z.object({
  result: z.object({
    meta: z.object({
      preTokenBalances: z.array(tokenBalance).nullish(),
      postTokenBalances: z.array(tokenBalance).nullish(),
    }),
  }),
});

// Parsed apart from the fee too: an answer without the signatures (an older recording) still gives the fee.
const signaturesSchema = z.object({
  result: z.object({ transaction: z.object({ signatures: z.array(z.string()).optional() }) }),
});

/** The change of every (owner, mint) pair between the balances before and after the transaction. */
function tokenChangesOf(
  before: readonly z.infer<typeof tokenBalance>[],
  after: readonly z.infer<typeof tokenBalance>[],
): TokenChange[] {
  const changes = new Map<string, TokenChange>();
  const add = (balance: z.infer<typeof tokenBalance>, sign: 1n | -1n) => {
    if (balance.owner === undefined) return;
    const key = `${balance.owner}:${balance.mint}`;
    const known = changes.get(key);
    changes.set(key, {
      owner: balance.owner,
      mint: balance.mint,
      decimals: balance.uiTokenAmount.decimals,
      units: (known?.units ?? 0n) + sign * BigInt(balance.uiTokenAmount.amount),
    });
  };
  before.forEach((balance) => add(balance, -1n));
  after.forEach((balance) => add(balance, 1n));
  return [...changes.values()];
}

/** What one call to the RPC gave. Only `missing` says the RPC has no such transaction. */
type Attempt =
  | {
      kind: "fee";
      lamports: string;
      tokenChanges: TokenChange[];
      signatureCount: number | null;
      facts?: TransactionFacts;
    }
  | { kind: "missing" }
  /** The RPC limited the call, failed, or did not answer in time: the same call may work a moment later. */
  | { kind: "retry" }
  /** The RPC refused the call or answered something this app does not understand: another try gives the same. */
  | { kind: "refused" };

function attemptFrom(body: unknown): Attempt {
  const parsed = answerSchema.safeParse(body);
  if (!parsed.success) return { kind: "refused" };
  const fee = parsed.data.result?.meta?.fee;
  if (fee === undefined) return { kind: "missing" };
  const balances = balancesSchema.safeParse(body);
  const tokenChanges = balances.success
    ? tokenChangesOf(
        balances.data.result.meta.preTokenBalances ?? [],
        balances.data.result.meta.postTokenBalances ?? [],
      )
    : [];
  const signatures = signaturesSchema.safeParse(body);
  const signatureCount = signatures.success ? (signatures.data.result.transaction.signatures?.length ?? null) : null;
  const facts = transactionFacts(body);
  return { kind: "fee", lamports: String(fee), tokenChanges, signatureCount, ...(facts !== null && { facts }) };
}

const withoutKind = ({ kind: _kind, ...read }: Extract<Attempt, { kind: "fee" }>) => read;

/** The RPC url can carry a provider key, so nothing from the failure leaves this function. */
async function attempt(signature: string, config: AppConfig, timeoutMs: number): Promise<Attempt> {
  let response: Response;
  try {
    response = await fetch(config.solanaRpcUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "getTransaction",
        params: [signature, { maxSupportedTransactionVersion: MAX_SUPPORTED_TRANSACTION_VERSION }],
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    return { kind: "retry" };
  }
  if (response.status === HTTP_TOO_MANY_REQUESTS || response.status >= HTTP_INTERNAL_SERVER_ERROR) {
    return { kind: "retry" };
  }
  if (!response.ok) return { kind: "refused" };
  try {
    return attemptFrom(await response.json());
  } catch {
    return { kind: "refused" };
  }
}

/**
 * What the RPC reads of one report share (the fees and the mints). `deadlineMs` (epoch milliseconds) ends them all: a
 * call never starts after it. `exhausted` ends them too, with no call for the rest: it is set by a read the RPC refused
 * (a key or an address it does not accept: another try gives the same), and by more reads than `SOLANA_RPC_CONCURRENCY`
 * that the RPC did not serve in a row, which says it is down or has blocked the address. One stalled read does not set
 * it: the gate paces the next calls. `failedInARow` counts the reads in a row that the RPC did not serve after their tries.
 */
export type FeeReadBudget = { deadlineMs: number; exhausted: boolean; failedInARow?: number };

/** A read has ended: the budget learns whether the RPC served it. */
export function noteRpcRead({ solanaRpc }: AppConfig, budget: FeeReadBudget, served: boolean): void {
  budget.failedInARow = served ? 0 : (budget.failedInARow ?? 0) + 1;
  if (budget.failedInARow > solanaRpc.concurrency) budget.exhausted = true;
}

export type NetworkFeeOptions = { fixturesDir?: string; budget?: FeeReadBudget };

let gate: RpcGate | undefined;

/** The pace of every call this process makes to the RPC for a report: the RPC counts calls by address, not by report. */
export function rpcGate({ solanaRpc }: Pick<AppConfig, "solanaRpc">): RpcGate {
  gate ??= new RpcGate({
    minIntervalMs: solanaRpc.minIntervalMs,
    coolDownBaseMs: solanaRpc.retryBaseDelayMs,
    coolDownMaxMs: solanaRpc.retryBaseDelayMs * 2 ** solanaRpc.retries,
  });
  return gate;
}

/** Tries the RPC up to `1 + retries` times, each when the gate lets it start, while the budget lasts. */
async function readFromRpc(signature: string, config: AppConfig, budget: FeeReadBudget): Promise<NetworkFeeRead> {
  const { retries, tryTimeoutMs } = config.solanaRpc;
  const calls = rpcGate(config);
  for (let tried = 0; tried <= retries; tried++) {
    if (budget.exhausted || !(await calls.enter(budget.deadlineMs - Date.now()))) break;
    const timeoutMs = Math.min(tryTimeoutMs, budget.deadlineMs - Date.now());
    if (timeoutMs < 1) break;
    const result = await attempt(signature, config, timeoutMs);
    if (result.kind === "refused") {
      budget.exhausted = true;
      break;
    }
    if (result.kind === "retry") {
      calls.limited();
      continue;
    }
    calls.served();
    noteRpcRead(config, budget, true);
    if (result.kind === "missing") return { status: "not_read" };
    return { status: "read", ...withoutKind(result), readAt: Date.now() };
  }
  noteRpcRead(config, budget, false);
  return { status: "rpc_limited" };
}

type ReadFee = Extract<NetworkFeeRead, { status: "read" }>;

/** Only finished reads are kept, so a read cut short by one report's budget never answers another report. */
let feeCache: TtlCache<ReadFee> | undefined;

async function readLive(signature: string, config: AppConfig, budget: FeeReadBudget): Promise<NetworkFeeRead> {
  const { report, solanaRpc } = config;
  feeCache ??= new TtlCache<ReadFee>(
    solanaRpc.feeCacheSeconds * MS_PER_SECOND,
    0,
    report.maxTrades * report.cacheMaxWallets,
  );
  const kept = feeCache.peek(signature);
  if (kept !== undefined) return await kept;
  const read = await readFromRpc(signature, config, budget);
  if (read.status === "read") await feeCache.get(signature, () => Promise.resolve(read));
  return read;
}

/**
 * The network fee of a transaction in lamports (`meta.fee`), as integer text, and its signature count, which gives the
 * base fee (`feeParts`). A fee that was read is kept, because it
 * never changes. `not_read` is a transaction the RPC answers as missing (pruned). `rpc_limited` is every other way the
 * RPC did not serve the read: rate limit, error status, error body, timeout, a dropped connection, or the budget of
 * the report spent. Neither fails the report: the row shows the fee as unavailable.
 */
export async function readNetworkFee(
  signature: string,
  config: AppConfig,
  { fixturesDir = FIXTURES_DIR, budget = { deadlineMs: Infinity, exhausted: false } }: NetworkFeeOptions = {},
): Promise<NetworkFeeRead> {
  if (config.demoMode) {
    try {
      const attempted = attemptFrom(await readTransactionFixture(signature, fixturesDir));
      return attempted.kind === "fee" ? { status: "read", ...withoutKind(attempted) } : { status: "not_read" };
    } catch {
      return { status: "not_read" };
    }
  }
  return readLive(signature, config, budget);
}
