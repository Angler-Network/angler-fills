import "server-only";
import { type AppConfig, getConfig } from "@/lib/config/config";
import { MS_PER_SECOND } from "@/lib/shared/time";
import { TtlCache } from "@/lib/shared/async/ttl-cache";
import { retryOnTimeout } from "@/lib/api/retry-timeout";
import { buildWalletReport } from "../build-report";
import { isFillingFees, startFeeFill } from "../solana/fee-fill";
import { REPORT_CACHE_KEY } from "./report-cache-key";
import { createReadCache, forgetFailedReads } from "./request-cache";
import { finishProgress, NO_PROGRESS, trackProgress, type ProgressSink } from "../report-progress";
import type { WalletReport } from "../../schema/report-schema";

/** The report lacks fees or Token-2022 mints the Solana RPC limited, or the news of coins that were not read: a later build may have them. */
function isIncomplete(report: WalletReport): boolean {
  const { latency } = report;
  return (
    report.totals.transactionsNetworkFeeRpcLimited > 0 ||
    report.totals.mintsMultiplierNotRead > 0 ||
    (latency.status === "ready" && latency.news.unreadCoins.length > 0)
  );
}

/**
 * The pages and the route handlers are bundled apart, so each holds its own copy of this module. The cache is kept on
 * `globalThis` so that a report a route built is the one a page's head reads.
 */
const holder = globalThis as typeof globalThis & { [REPORT_CACHE_KEY]?: TtlCache<WalletReport> };

const sharedCache = (): TtlCache<WalletReport> | undefined => holder[REPORT_CACHE_KEY];

/** True when the report of the wallet is kept, or being built for a request that came first: answering costs no upstream call. */
export function hasCachedReport(wallet: string): boolean {
  return sharedCache()?.peek(wallet) !== undefined;
}

/**
 * The finished report of the wallet when one is kept, else undefined: a build still running is not waited for, and a
 * failed one is not a report. It starts no build and makes no upstream call.
 */
export async function peekCachedReport(wallet: string): Promise<WalletReport | undefined> {
  const kept = sharedCache()?.peek(wallet);
  if (kept === undefined) return undefined;
  // A promise that has settled wins the race by its place in the array; one still pending loses to the second.
  return Promise.race([kept, Promise.resolve(undefined)]).catch(() => undefined);
}

/**
 * One build: the request that starts it owns the retry. A provider that did not answer in time is asked again once,
 * with the same call budget and the answers that did come, so both tries together stay within
 * `REPORT_MAX_COINGECKO_CALLS`. Requests that join the build wait for its result and never retry it.
 * A report that lacks fees the RPC limited starts the background read of the rest (`startFeeFill`): it builds the
 * report again from the answers this build kept, so the wallet's trades and pools are not asked of Coingecko again (only the SOL price that prices the new fees is read), and keeps each better report in the cache.
 */
async function buildWithRetry(wallet: string, config: AppConfig): Promise<WalletReport> {
  const budget = createReadCache(config.report.maxCoingeckoCalls);
  const now = new Date();
  const attempt = (sink: ProgressSink) => () => {
    forgetFailedReads(budget);
    return buildWalletReport(wallet, config, now, budget, sink);
  };
  const progress = trackProgress(wallet);
  let report: WalletReport;
  try {
    report = await retryOnTimeout(attempt(progress));
  } finally {
    finishProgress(wallet);
  }
  if (config.coingecko.cacheSeconds > 0) {
    startFeeFill({
      wallet,
      rounds: config.report.feeFillRounds,
      first: report,
      rebuild: attempt(NO_PROGRESS),
      publish: (better) => sharedCache()?.replace(wallet, better),
      finish: (last) => {
        if (isIncomplete(last)) sharedCache()?.shorten(wallet, config.report.limitedCacheSeconds * MS_PER_SECOND);
      },
    });
  }
  return report;
}

/**
 * Finished reports by wallet, in memory, so a reload or a second tab does not repeat the fan-out to Coingecko.
 * A failed build is not kept. A report that lacks fees the Solana RPC limited, or the news of coins
 * that were not read, is kept only for `REPORT_LIMITED_CACHE_SECONDS` (a report whose fees the server is still reading
 * in the background is kept as long as it reads, each better report for a whole life): a reload after that builds it again and reads just the missing fees (the others come
 * from the fee cache), and reloads before it do not rebuild the whole report.
 * `COINGECKO_CACHE_SECONDS=0` turns the cache off.
 */
export async function cachedWalletReport(wallet: string, config: AppConfig = getConfig()): Promise<WalletReport> {
  const ttlMs = config.coingecko.cacheSeconds * MS_PER_SECOND;
  if (ttlMs <= 0) return buildWithRetry(wallet, config);
  const cache = (holder[REPORT_CACHE_KEY] ??= new TtlCache<WalletReport>(ttlMs, 0, config.report.cacheMaxWallets));
  const report = await cache.get(wallet, () => buildWithRetry(wallet, config));
  if (isIncomplete(report) && !isFillingFees(wallet)) {
    cache.shorten(wallet, config.report.limitedCacheSeconds * MS_PER_SECOND);
  }
  return report;
}
