import "server-only";
import { setTimeout as sleep } from "node:timers/promises";
import { z } from "zod";
import type { AppConfig } from "@/lib/config";
import { FIXTURES_DIR } from "@/lib/fixtures-dir";
import { HTTP_TOO_MANY_REQUESTS } from "@/lib/http-status";
import { MS_PER_SECOND } from "@/lib/time";
import { TtlCache } from "@/lib/ttl-cache";
import type { NetworkFeeRead } from "./network-fee-read";
import { readTransactionFixture } from "./transaction-fixtures";
import { MAX_SUPPORTED_TRANSACTION_VERSION } from "./transaction-version";

const getTransactionSchema = z.object({
  result: z.object({ meta: z.object({ fee: z.number().int().nonnegative() }).nullable() }).nullable(),
});

/** The RPC limited the call or did not answer in time: the same call may work a moment later. */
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

/** Half of the doubled pause is fixed and half is random, so the reads of one report do not retry in step. */
function backoffMs(baseDelayMs: number, retry: number): number {
  const ceiling = baseDelayMs * 2 ** retry;
  return ceiling / 2 + Math.random() * (ceiling / 2);
}

export type NetworkFeeOptions = {
  fixturesDir?: string;
  /** Epoch milliseconds. A read that cannot finish before it gives up as `rpc_limited`. */
  deadlineMs?: number;
};

/**
 * Tries the RPC up to `1 + retries` times with a growing pause, as long as each wait ends before the deadline.
 * The RPC url can carry a provider key, so no error text from here leaves the function.
 */
async function readFromRpc(signature: string, config: AppConfig, deadlineMs: number): Promise<NetworkFeeRead> {
  const { retries, retryBaseDelayMs } = config.solanaRpc;
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (Date.now() >= deadlineMs) return { status: "rpc_limited" };
    try {
      const lamports = feeOf(await fetchTransaction(signature, config));
      return lamports === null ? { status: "not_read" } : { status: "read", lamports };
    } catch (error) {
      if (!(error instanceof RetryableRpcError)) return { status: "not_read" };
    }
    const pause = backoffMs(retryBaseDelayMs, attempt);
    if (attempt === retries || Date.now() + pause >= deadlineMs) break;
    await sleep(pause);
  }
  return { status: "rpc_limited" };
}

/** The fee of a read that failed is not kept: the next report asks again. */
class FeeNotRead extends Error {
  constructor(readonly read: NetworkFeeRead) {
    super("network fee not read");
  }
}

let feeCache: TtlCache<string> | undefined;

async function readCached(signature: string, config: AppConfig, deadlineMs: number): Promise<NetworkFeeRead> {
  const { report, solanaRpc } = config;
  feeCache ??= new TtlCache<string>(
    solanaRpc.feeCacheSeconds * MS_PER_SECOND,
    0,
    report.maxTrades * report.cacheMaxWallets,
  );
  try {
    const lamports = await feeCache.get(signature, async () => {
      const read = await readFromRpc(signature, config, deadlineMs);
      if (read.status !== "read") throw new FeeNotRead(read);
      return read.lamports;
    });
    return { status: "read", lamports };
  } catch (error) {
    if (error instanceof FeeNotRead) return error.read;
    throw error;
  }
}

/**
 * The network fee of a transaction in lamports (`meta.fee`), as integer text. A fee that was read is kept, because
 * it never changes. `not_read` is a transaction the RPC does not return (pruned, bad answer, error); `rpc_limited`
 * is one the RPC would not serve within the retries and the deadline. Neither fails the report: the row shows the
 * fee as unavailable.
 */
export async function readNetworkFee(
  signature: string,
  config: AppConfig,
  { fixturesDir = FIXTURES_DIR, deadlineMs = Infinity }: NetworkFeeOptions = {},
): Promise<NetworkFeeRead> {
  try {
    if (config.demoMode) {
      const lamports = feeOf(await readTransactionFixture(signature, fixturesDir));
      return lamports === null ? { status: "not_read" } : { status: "read", lamports };
    }
    return await readCached(signature, config, deadlineMs);
  } catch {
    return { status: "not_read" };
  }
}
