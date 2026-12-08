import "server-only";
import { type AppConfig, getConfig } from "@/lib/config";
import { MS_PER_SECOND } from "@/lib/time";
import { TtlCache } from "@/lib/ttl-cache";
import { buildWalletReport } from "./build-report";
import type { WalletReport } from "./report-schema";

let shared: TtlCache<WalletReport> | undefined;

/**
 * Finished reports by wallet, in memory, so a reload or a second tab does not repeat the fan-out to Coingecko.
 * A failed build is not kept. `COINGECKO_CACHE_SECONDS=0` turns the cache off.
 */
export function cachedWalletReport(wallet: string, config: AppConfig = getConfig()): Promise<WalletReport> {
  const ttlMs = config.coingecko.cacheSeconds * MS_PER_SECOND;
  if (ttlMs <= 0) return buildWalletReport(wallet, config);
  shared ??= new TtlCache<WalletReport>(ttlMs, 0, config.report.cacheMaxWallets);
  return shared.get(wallet, () => buildWalletReport(wallet, config));
}
