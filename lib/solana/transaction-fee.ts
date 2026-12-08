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

const getTransactionSchema = z.object({
  result: z.object({ meta: z.object({ fee: z.number().int().nonnegative() }).nullable() }).nullable(),
});

class RetryableRpcError extends Error {}

function feeOf(body: unknown): string | null {
  const parsed = getTransactionSchema.safeParse(body);
  const fee = parsed.success ? parsed.data.result?.meta?.fee : undefined;
  return fee === undefined ? null : String(fee);
}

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

export type NetworkFeeOptions = { fixturesDir?: string; retryDelayMs?: number };

/**
 * The network fee of a transaction in lamports (`meta.fee`), as integer text. A rate limit or a timeout is tried
 * once more. Null when the transaction still cannot be read (pruned, bad answer, second failure): the report then
 * shows the fee as unavailable instead of failing. The RPC url can carry a provider key, so no error text from
 * here leaves the function.
 */
export async function readNetworkFeeLamports(
  signature: string,
  config: AppConfig,
  { fixturesDir = FIXTURES_DIR, retryDelayMs = RETRY_DELAY_MS }: NetworkFeeOptions = {},
): Promise<string | null> {
  try {
    const body = config.demoMode
      ? await readTransactionFixture(signature, fixturesDir)
      : await fetchWithOneRetry(signature, config, retryDelayMs);
    return feeOf(body);
  } catch {
    return null;
  }
}
