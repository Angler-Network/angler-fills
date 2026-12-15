import "server-only";
import { type AppConfig, getConfig } from "@/lib/config/config";
import { MS_PER_SECOND } from "@/lib/shared/time";
import { TtlCache } from "@/lib/shared/async/ttl-cache";
import { buildTxReport } from "./build-tx-report";
import type { TxReport } from "./tx-report-schema";

let cache: TtlCache<TxReport> | undefined;

/** True when the report of the transaction is kept, or being built for a request that came first: no upstream call. */
export function hasCachedTxReport(signature: string): boolean {
  return cache?.peek(signature) !== undefined;
}

/**
 * Reports by signature, kept for `COINGECKO_CACHE_SECONDS` like a wallet's, so a reload does not read Coingecko and the
 * RPC again. A failed build is not kept. `COINGECKO_CACHE_SECONDS=0` turns the cache off.
 */
export function cachedTxReport(signature: string, config: AppConfig = getConfig()): Promise<TxReport> {
  const ttlMs = config.coingecko.cacheSeconds * MS_PER_SECOND;
  if (ttlMs <= 0) return buildTxReport(signature, config);
  cache ??= new TtlCache<TxReport>(ttlMs, 0, config.report.cacheMaxWallets);
  return cache.get(signature, () => buildTxReport(signature, config));
}
