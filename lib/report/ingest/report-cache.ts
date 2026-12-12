import "server-only";
import { type AppConfig, getConfig } from "@/lib/config";
import { MS_PER_SECOND } from "@/lib/time";
import { TtlCache } from "@/lib/ttl-cache";
import { retryOnTimeout } from "@/lib/api/retry-timeout";
import { buildWalletReport } from "./build-report";
import { finishProgress, trackProgress } from "./report-progress";
import { createReadCache, forgetFailedReads } from "./request-cache";
import type { WalletReport } from "./report-schema";

/** The report lacks fees or Token-2022 mints the Solana RPC limited, or the news of coins that were not read: a later build may have them. */
function isIncomplete(report: WalletReport): boolean {
  const { latency } = report;
  return (
    report.totals.transactionsNetworkFeeRpcLimited > 0 ||
    report.totals.mintsMultiplierNotRead > 0 ||
    (latency.status === "ready" && latency.news.unreadCoins.length > 0)
  );
}

let shared: TtlCache<WalletReport> | undefined;

/** True when the report of the wallet is kept, or being built for a request that came first: answering costs no upstream call. */
export function hasCachedReport(wallet: string): boolean {
  return shared?.peek(wallet) !== undefined;
}

/**
 * One build: the request that starts it owns the retry. A provider that did not answer in time is asked again once,
 * with the same call budget and the answers that did come, so both tries together stay within
 * `REPORT_MAX_COINGECKO_CALLS`. Requests that join the build wait for its result and never retry it.
 */
async function buildWithRetry(wallet: string, config: AppConfig): Promise<WalletReport> {
  const budget = createReadCache(config.report.maxCoingeckoCalls);
  const progress = trackProgress(wallet);
  try {
    return await retryOnTimeout(() => {
      forgetFailedReads(budget);
      return buildWalletReport(wallet, config, new Date(), budget, progress);
    });
  } finally {
    finishProgress(wallet);
  }
}

/**
 * Finished reports by wallet, in memory, so a reload or a second tab does not repeat the fan-out to Coingecko.
 * A failed build is not kept. A report that lacks fees the Solana RPC limited, or the news of coins
 * that were not read, is kept only for `REPORT_LIMITED_CACHE_SECONDS`: a reload after that builds it again and reads just the missing fees (the others come
 * from the fee cache), and reloads before it do not rebuild the whole report.
 * `COINGECKO_CACHE_SECONDS=0` turns the cache off.
 */
export async function cachedWalletReport(wallet: string, config: AppConfig = getConfig()): Promise<WalletReport> {
  const ttlMs = config.coingecko.cacheSeconds * MS_PER_SECOND;
  if (ttlMs <= 0) return buildWithRetry(wallet, config);
  shared ??= new TtlCache<WalletReport>(ttlMs, 0, config.report.cacheMaxWallets);
  const report = await shared.get(wallet, () => buildWithRetry(wallet, config));
  if (isIncomplete(report)) shared.shorten(wallet, config.report.limitedCacheSeconds * MS_PER_SECOND);
  return report;
}
