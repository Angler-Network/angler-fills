import "server-only";
import { setTimeout as sleep } from "node:timers/promises";
import { z } from "zod";
import type { AppConfig } from "@/lib/config";
import { FIXTURES_DIR } from "@/lib/fixtures-dir";
import { HTTP_INTERNAL_SERVER_ERROR, HTTP_TOO_MANY_REQUESTS } from "@/lib/http-status";
import { MS_PER_SECOND } from "@/lib/time";
import { TtlCache } from "@/lib/ttl-cache";
import type { NetworkFeeRead, TokenChange } from "./network-fee-read";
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
  | { kind: "fee"; lamports: string; tokenChanges: TokenChange[] }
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
  return { kind: "fee", lamports: String(fee), tokenChanges };
}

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

/** Half of the doubled pause is fixed and half is random, so the reads of one report do not retry in step. */
function backoffMs(baseDelayMs: number, retry: number): number {
  const ceiling = baseDelayMs * 2 ** retry;
  return ceiling / 2 + Math.random() * (ceiling / 2);
}

/**
 * What the fee reads of one report share. `deadlineMs` (epoch milliseconds) ends them all: a call never runs past it.
 * `exhausted` is set by the first read that the RPC would not serve after its retries: the reads that follow make no
 * call, so a rate limited endpoint is not hit by the rest of the report.
 */
export type FeeReadBudget = { deadlineMs: number; exhausted: boolean };

export type NetworkFeeOptions = { fixturesDir?: string; budget?: FeeReadBudget };

/** Tries the RPC up to `1 + retries` times with a growing pause, while the budget lasts. */
async function readFromRpc(signature: string, config: AppConfig, budget: FeeReadBudget): Promise<NetworkFeeRead> {
  const { retries, retryBaseDelayMs } = config.solanaRpc;
  for (let tried = 0; tried <= retries; tried++) {
    const timeoutMs = Math.min(config.upstreamTimeoutMs, budget.deadlineMs - Date.now());
    if (budget.exhausted || timeoutMs < 1) break;
    const result = await attempt(signature, config, timeoutMs);
    if (result.kind === "fee") {
      return { status: "read", lamports: result.lamports, tokenChanges: result.tokenChanges, readAt: Date.now() };
    }
    if (result.kind === "missing") return { status: "not_read" };
    if (result.kind === "refused") break;
    const pause = backoffMs(retryBaseDelayMs, tried);
    if (tried === retries || Date.now() + pause >= budget.deadlineMs) break;
    await sleep(pause);
  }
  budget.exhausted = true;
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
 * The network fee of a transaction in lamports (`meta.fee`), as integer text. A fee that was read is kept, because it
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
      return attempted.kind === "fee"
        ? { status: "read", lamports: attempted.lamports, tokenChanges: attempted.tokenChanges }
        : { status: "not_read" };
    } catch {
      return { status: "not_read" };
    }
  }
  return readLive(signature, config, budget);
}
