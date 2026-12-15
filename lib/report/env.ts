import { NEWS_MAX_PAGES } from "@/lib/angler/news/news-pages";
import { z } from "zod";
import { type LabelledAddress, labelledAddressList } from "@/lib/config/address-list";
import { solanaSignatureSchema } from "@/lib/solana/transaction/signature";
import {
  nonNegativeInt,
  optionalText,
  positiveDecimalText,
  positiveInt,
  positiveIntMax,
} from "@/lib/config/env-parsers";

/** Upper bounds: a typo in the env must not turn one report into thousands of Coingecko calls. */
const MAX_REPORT_TRADES = 2000;
const MAX_REPORT_CONCURRENCY = 20;
const MAX_REPORT_COINGECKO_CALLS = 1000;
const MAX_REPORT_CACHE_WALLETS = 500;
const MAX_SOL_FEE_POOL_FALLBACKS = 5;
const MAX_PRICE_DEVIATION_BPS = 100_000;
const MAX_LIMITED_CACHE_SECONDS = 3600;
const MAX_FEE_FILL_ROUNDS = 20;
const MAX_LATENCY_NEWS_CONCURRENCY = 10;
const MAX_LATENCY_NEWS_CALLS = 1000;
const MAX_EXAMPLE_WALLETS = 3;

export const reportEnvShape = {
  REPORT_MAX_TRADES: positiveIntMax(MAX_REPORT_TRADES),
  REPORT_CONCURRENCY: positiveIntMax(MAX_REPORT_CONCURRENCY),
  REPORT_MAX_COINGECKO_CALLS: positiveIntMax(MAX_REPORT_COINGECKO_CALLS),
  REPORT_CACHE_MAX_WALLETS: positiveIntMax(MAX_REPORT_CACHE_WALLETS),
  SOL_FEE_POOL_FALLBACKS: positiveIntMax(MAX_SOL_FEE_POOL_FALLBACKS),
  REPORT_MIN_POOL_LIQUIDITY_USD: positiveDecimalText,
  REPORT_MAX_PRICE_DEVIATION_BPS: positiveIntMax(MAX_PRICE_DEVIATION_BPS),
  REPORT_LIMITED_CACHE_SECONDS: nonNegativeInt.max(MAX_LIMITED_CACHE_SECONDS),
  REPORT_FEE_FILL_ROUNDS: nonNegativeInt.max(MAX_FEE_FILL_ROUNDS),
  // Blank means no examples on the report page.
  REPORT_EXAMPLE_WALLETS: optionalText.pipe(labelledAddressList(MAX_EXAMPLE_WALLETS).optional()),
  // Blank means no sample on the transaction check.
  REPORT_TX_SAMPLE_SIGNATURE: optionalText.pipe(solanaSignatureSchema.optional()),
  REPORT_TX_DEMO_SAMPLE_SIGNATURE: optionalText.pipe(solanaSignatureSchema.optional()),
  LATENCY_NEWS_CONCURRENCY: positiveIntMax(MAX_LATENCY_NEWS_CONCURRENCY),
  // A coin reads up to NEWS_MAX_PAGES pages, so a smaller budget could not always read even one coin.
  LATENCY_NEWS_MAX_CALLS: positiveInt.min(NEWS_MAX_PAGES).max(MAX_LATENCY_NEWS_CALLS),
};

export type ReportSettings = {
  /** Most wallet trades one report reads, anomalous ones included. A wallet with more is cut and the report says so. */
  maxTrades: number;
  /** Coingecko calls one report may send. The swaps whose market data would need more are listed as not read. */
  maxCoingeckoCalls: number;
  /** Swaps whose transaction and market data are read at the same time. */
  concurrency: number;
  /** Finished reports kept in memory, one per wallet, for `COINGECKO_CACHE_SECONDS`. */
  cacheMaxWallets: number;
  /** SOL pools tried per swap for the network fee, best first: the next one is read when the one before has no candle within the gap. */
  solFeePoolFallbacks: number;
  /** A pool whose current liquidity (USD, decimal string) is below this is "thin" on the spot screen. */
  minPoolLiquidityUsd: string;
  /** A swap whose fill is more than this many bps from the fill the benchmarks imply has an unreliable market price. */
  maxPriceDeviationBps: number;
  /** How long a report that lacks fees the Solana RPC limited stays in the cache (at most `COINGECKO_CACHE_SECONDS`). 0 keeps none. A reload after it reads only the missing fees. */
  limitedCacheSeconds: number;
  /** Times the server reads again, in the background, the network fees and mints the Solana RPC limited in a report, until all are read. 0 turns it off. */
  feeFillRounds: number;
  /** Wallets with swaps that the report page offers as examples, as cards above the address field, each with a label. Empty shows none. */
  exampleWallets: LabelledAddress[];
  /** A swap signature the transaction check offers as a sample on the live site, or null for none. */
  txSampleSignature: string | null;
  /** The sample in demo mode: a swap whose transaction and prices are recorded in the fixtures. */
  txDemoSampleSignature: string | null;
  /** Coins whose news is read from Angler at the same time for the latency section. */
  latencyNewsConcurrency: number;
  /** Angler calls (one per page) one report may spend on the news of its coins. A coin that meets an empty budget is skipped and listed. */
  latencyNewsMaxCalls: number;
};

export function reportSettings(e: z.output<z.ZodObject<typeof reportEnvShape>>): ReportSettings {
  return {
    maxTrades: e.REPORT_MAX_TRADES,
    maxCoingeckoCalls: e.REPORT_MAX_COINGECKO_CALLS,
    concurrency: e.REPORT_CONCURRENCY,
    cacheMaxWallets: e.REPORT_CACHE_MAX_WALLETS,
    solFeePoolFallbacks: e.SOL_FEE_POOL_FALLBACKS,
    minPoolLiquidityUsd: e.REPORT_MIN_POOL_LIQUIDITY_USD,
    maxPriceDeviationBps: e.REPORT_MAX_PRICE_DEVIATION_BPS,
    limitedCacheSeconds: e.REPORT_LIMITED_CACHE_SECONDS,
    feeFillRounds: e.REPORT_FEE_FILL_ROUNDS,
    exampleWallets: e.REPORT_EXAMPLE_WALLETS ?? [],
    txSampleSignature: e.REPORT_TX_SAMPLE_SIGNATURE ?? null,
    txDemoSampleSignature: e.REPORT_TX_DEMO_SAMPLE_SIGNATURE ?? null,
    latencyNewsConcurrency: e.LATENCY_NEWS_CONCURRENCY,
    latencyNewsMaxCalls: e.LATENCY_NEWS_MAX_CALLS,
  };
}

/** The sample the transaction check offers: the live one, or in demo mode the recorded one. */
export function txSampleOf(
  report: Pick<ReportSettings, "txSampleSignature" | "txDemoSampleSignature">,
  demoMode: boolean,
) {
  return demoMode ? report.txDemoSampleSignature : report.txSampleSignature;
}
