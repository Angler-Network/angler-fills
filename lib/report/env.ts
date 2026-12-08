import type { z } from "zod";
import { NEWS_MAX_PAGES } from "@/lib/angler/news-window";
import { nonNegativeInt, positiveDecimalText, positiveInt, positiveIntMax } from "@/lib/env-parsers";

/** Upper bounds: a typo in the env must not turn one report into thousands of Coingecko calls. */
const MAX_REPORT_TRADES = 2000;
const MAX_REPORT_CONCURRENCY = 20;
const MAX_REPORT_CACHE_WALLETS = 500;
const MAX_SOL_FEE_POOL_FALLBACKS = 5;
const MAX_LATENCY_LOOKBACK_HOURS = 24 * 30;
const MAX_PRICE_DEVIATION_BPS = 100_000;
const MAX_LIMITED_CACHE_SECONDS = 3600;
const MAX_LATENCY_NEWS_CONCURRENCY = 10;
const MAX_LATENCY_NEWS_CALLS = 1000;

export const reportEnvShape = {
  REPORT_MAX_TRADES: positiveIntMax(MAX_REPORT_TRADES),
  REPORT_CONCURRENCY: positiveIntMax(MAX_REPORT_CONCURRENCY),
  REPORT_CACHE_MAX_WALLETS: positiveIntMax(MAX_REPORT_CACHE_WALLETS),
  SOL_FEE_POOL_FALLBACKS: positiveIntMax(MAX_SOL_FEE_POOL_FALLBACKS),
  LATENCY_MAX_LOOKBACK_HOURS: positiveIntMax(MAX_LATENCY_LOOKBACK_HOURS),
  REPORT_MIN_POOL_LIQUIDITY_USD: positiveDecimalText,
  REPORT_MAX_PRICE_DEVIATION_BPS: positiveIntMax(MAX_PRICE_DEVIATION_BPS),
  REPORT_LIMITED_CACHE_SECONDS: nonNegativeInt.max(MAX_LIMITED_CACHE_SECONDS),
  LATENCY_NEWS_CONCURRENCY: positiveIntMax(MAX_LATENCY_NEWS_CONCURRENCY),
  // A coin reads up to NEWS_MAX_PAGES pages, so a smaller budget could not always read even one coin.
  LATENCY_NEWS_MAX_CALLS: positiveInt.min(NEWS_MAX_PAGES).max(MAX_LATENCY_NEWS_CALLS),
};

export type ReportSettings = {
  /** Most wallet trades one report reads, anomalous ones included. A wallet with more is cut and the report says so. */
  maxTrades: number;
  /** Swaps whose transaction and market data are read at the same time. */
  concurrency: number;
  /** Finished reports kept in memory, one per wallet, for `COINGECKO_CACHE_SECONDS`. */
  cacheMaxWallets: number;
  /** SOL pools tried per swap for the network fee, best first: the next one is read when the one before has no candle within the gap. */
  solFeePoolFallbacks: number;
  /** An article older than this at the swap (from its ingest) is not joined to it: the delay cost would be the price trend. */
  latencyMaxLookbackHours: number;
  /** With `maxPriceDeviationBps`: a swap in a pool whose current liquidity (USD, decimal string) is below this, and whose fill is further off, has an unreliable market price. */
  minPoolLiquidityUsd: string;
  /** A fill more than this many bps from the fill the benchmarks imply is flagged; in a pool below `minPoolLiquidityUsd` it is unreliable. */
  maxPriceDeviationBps: number;
  /** How long a report that lacks fees the Solana RPC limited stays in the cache (at most `COINGECKO_CACHE_SECONDS`). 0 keeps none. A reload after it reads only the missing fees. */
  limitedCacheSeconds: number;
  /** Coins whose news is read from Angler at the same time for the latency section. */
  latencyNewsConcurrency: number;
  /** Angler calls (one per page) one report may spend on the news of its coins. A coin that meets an empty budget is skipped and listed. */
  latencyNewsMaxCalls: number;
};

export function reportSettings(e: z.output<z.ZodObject<typeof reportEnvShape>>): ReportSettings {
  return {
    maxTrades: e.REPORT_MAX_TRADES,
    concurrency: e.REPORT_CONCURRENCY,
    cacheMaxWallets: e.REPORT_CACHE_MAX_WALLETS,
    solFeePoolFallbacks: e.SOL_FEE_POOL_FALLBACKS,
    latencyMaxLookbackHours: e.LATENCY_MAX_LOOKBACK_HOURS,
    minPoolLiquidityUsd: e.REPORT_MIN_POOL_LIQUIDITY_USD,
    maxPriceDeviationBps: e.REPORT_MAX_PRICE_DEVIATION_BPS,
    limitedCacheSeconds: e.REPORT_LIMITED_CACHE_SECONDS,
    latencyNewsConcurrency: e.LATENCY_NEWS_CONCURRENCY,
    latencyNewsMaxCalls: e.LATENCY_NEWS_MAX_CALLS,
  };
}
