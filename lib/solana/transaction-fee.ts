import "server-only";
import { setTimeout as sleep } from "node:timers/promises";
import { z } from "zod";
import type { AppConfig } from "@/lib/config";
import { FIXTURES_DIR } from "@/lib/fixtures-dir";
import { readTransactionFixture } from "./transaction-fixtures";
import { MAX_SUPPORTED_TRANSACTION_VERSION } from "./transaction-version";
import { HTTP_TOO_MANY_REQUESTS } from "@/lib/http-status";

/** Pause before the one retry, so a rate-limited RPC has a moment to recover. */
const RETRY_DELAY_MS = 500;

const tokenBalance = z.object({
  mint: z.string(),
  owner: z.string().optional(),
  uiTokenAmount: z.object({ amount: z.string().regex(/^\d+$/), decimals: z.number().int().nonnegative() }),
});

const getTransactionSchema = z.object({
  result: z.object({ meta: z.object({ fee: z.number().int().nonnegative() }).nullable() }).nullable(),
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

/** What a transaction changed for one owner of one mint, in base units: negative when the owner paid. */
export type TokenChange = { owner: string; mint: string; units: bigint; decimals: number };

export type TransactionFacts = {
  /** The whole fee in lamports, as integer text. */
  feeLamports: string;
  tokenChanges: TokenChange[];
};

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
    const units = sign * BigInt(balance.uiTokenAmount.amount);
    changes.set(key, {
      owner: balance.owner,
      mint: balance.mint,
      decimals: balance.uiTokenAmount.decimals,
      units: (known?.units ?? 0n) + units,
    });
  };
  before.forEach((balance) => add(balance, -1n));
  after.forEach((balance) => add(balance, 1n));
  return [...changes.values()];
}

function factsOf(body: unknown): TransactionFacts | null {
  const parsed = getTransactionSchema.safeParse(body);
  const meta = parsed.success ? parsed.data.result?.meta : undefined;
  if (!meta) return null;
  const balances = balancesSchema.safeParse(body);
  return {
    feeLamports: String(meta.fee),
    tokenChanges: balances.success
      ? tokenChangesOf(
          balances.data.result.meta.preTokenBalances ?? [],
          balances.data.result.meta.postTokenBalances ?? [],
        )
      : [],
  };
}

class RetryableRpcError extends Error {}

async function fetchTransaction(signature: string, config: AppConfig): Promise<unknown> {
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
      signal: AbortSignal.timeout(config.upstreamTimeoutMs),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "TimeoutError") throw new RetryableRpcError();
    throw error;
  }
  if (response.status === HTTP_TOO_MANY_REQUESTS) throw new RetryableRpcError();
  return response.ok ? response.json() : undefined;
}

async function fetchWithOneRetry(signature: string, config: AppConfig, retryDelayMs: number): Promise<unknown> {
  try {
    return await fetchTransaction(signature, config);
  } catch (error) {
    if (!(error instanceof RetryableRpcError)) throw error;
    await sleep(retryDelayMs);
    return fetchTransaction(signature, config);
  }
}

export type TransactionFactsOptions = { fixturesDir?: string; retryDelayMs?: number };

/**
 * The network fee of a transaction in lamports (`meta.fee`) and what it changed in token balances. A rate limit or a
 * timeout is tried once more. Null when the transaction still cannot be read (pruned, bad answer, second failure): the
 * report then shows the fee as unavailable instead of failing. The RPC url can carry a provider key, so no error text
 * from here leaves the function.
 */
export async function readTransactionFacts(
  signature: string,
  config: AppConfig,
  { fixturesDir = FIXTURES_DIR, retryDelayMs = RETRY_DELAY_MS }: TransactionFactsOptions = {},
): Promise<TransactionFacts | null> {
  try {
    const body = config.demoMode
      ? await readTransactionFixture(signature, fixturesDir)
      : await fetchWithOneRetry(signature, config, retryDelayMs);
    return factsOf(body);
  } catch {
    return null;
  }
}
