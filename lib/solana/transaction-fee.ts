import "server-only";
import { z } from "zod";
import type { AppConfig } from "@/lib/config";
import { FIXTURES_DIR } from "@/lib/fixtures-dir";
import { readTransactionFixture } from "./transaction-fixtures";

const MAX_SUPPORTED_TRANSACTION_VERSION = 0;

const getTransactionSchema = z.object({
  result: z.object({ meta: z.object({ fee: z.number().int().nonnegative() }).nullable() }).nullable(),
});

function feeOf(body: unknown): string | null {
  const parsed = getTransactionSchema.safeParse(body);
  const fee = parsed.success ? parsed.data.result?.meta?.fee : undefined;
  return fee === undefined ? null : String(fee);
}

async function fetchTransaction(signature: string, config: AppConfig): Promise<unknown> {
  const response = await fetch(config.solanaRpcUrl, {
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
  return response.ok ? response.json() : undefined;
}

/**
 * The network fee of a transaction in lamports (`meta.fee`), as integer text. Null when the transaction cannot be
 * read (pruned, timeout, rate limit, bad answer): the report then shows the fee as unavailable instead of failing.
 * The RPC url can carry a provider key, so no error text from here leaves the function.
 */
export async function readNetworkFeeLamports(
  signature: string,
  config: AppConfig,
  fixturesDir = FIXTURES_DIR,
): Promise<string | null> {
  try {
    const body = config.demoMode
      ? await readTransactionFixture(signature, fixturesDir)
      : await fetchTransaction(signature, config);
    return feeOf(body);
  } catch {
    return null;
  }
}
