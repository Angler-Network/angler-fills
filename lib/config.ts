import { isAddress } from "@solana/kit";
import "server-only";
import { z } from "zod";
import { MAX_WINDOW_GAP_MINUTES, OHLCV_MAX_LIMIT } from "@/lib/coingecko/ohlcv";
import { ruleSchema } from "@/lib/headline/rule";
import { rateLimitEnvShape, rateLimitSettings } from "@/lib/rate-limit/env";
import type { RateLimitSettings } from "@/lib/rate-limit/request-limit";
import { IMPORTANCE_MAX, IMPORTANCE_MIN } from "@/lib/headline/types";
import { decimalAbove } from "@/lib/decimal-above";
import { type SwapSettings, swapEnvShape, swapSettings } from "@/lib/swap/env";

const booleanFromEnv = z
  .enum(["true", "false", ""])
  .optional()
  .transform((value) => value === "true");

const optionalSecret = z
  .string()
  .optional()
  .transform((value) => (value && value.trim() !== "" ? value.trim() : undefined));

const httpsUrl = z.url({ protocol: /^https$/ });

const solanaAddress = z.string().refine((value): boolean => isAddress(value), "a Solana address");

const addressList = z
  .string()
  .transform((value) =>
    value
      .split(",")
      .map((item) => item.trim())
      .filter((item) => item !== ""),
  )
  .pipe(z.array(solanaAddress).min(1));

/** Upper bounds: a typo in the env must not turn one report into thousands of Coingecko calls. */
const MAX_REPORT_TRADES = 2000;
const MAX_REPORT_CONCURRENCY = 20;
const MAX_REPORT_CACHE_WALLETS = 500;
const MAX_SOL_FEE_POOL_FALLBACKS = 5;
/** Each page is one Pro call, and one anonymous backtest reads all of them. */
const MAX_HEADLINE_CANDLE_PAGES = 6;
const MAX_LATENCY_LOOKBACK_HOURS = 24 * 30;
/** The gauge's candle window is the horizon plus the gap plus two candles, and one OHLCV call returns at most OHLCV_MAX_LIMIT. */
const MAX_GAUGE_HORIZON_MINUTES = OHLCV_MAX_LIMIT - MAX_WINDOW_GAP_MINUTES - 2;
const MAX_GAUGE_TOKENS = 20;
const MAX_GAUGE_CANDLE_CALLS = 200;
const MAX_GAUGE_ITEMS_PER_TOKEN = 200;
const MAX_GAUGE_CACHE_ENTRIES = 2000;
const MAX_GAUGE_CANDLE_REACH_DAYS = 365;
const MAX_PERCENT = 100;
/** Angler rate limits are not published: an armed tab never polls faster than every 10 seconds, whatever the env says. */
const MIN_HEADLINE_POLL_SECONDS = 10;
const MAX_HEADLINE_POLL_SECONDS = 3600;
const MAX_HEADLINE_POLL_LOOKBACK_MINUTES = 24 * 60;
const MAX_HEADLINE_CACHE_TOKENS = 2000;

export const envSchema = z
  .object({
    COINGECKO_API_KEY: optionalSecret,
    COINGECKO_PRO_BASE_URL: httpsUrl,
    COINGECKO_PUBLIC_BASE_URL: httpsUrl,
    COINGECKO_PUBLIC_API_BASE_URL: httpsUrl,
    COINGECKO_NETWORK: z.string().min(1),
    COINGECKO_CACHE_SECONDS: z.coerce.number().int().nonnegative(),
    COINGECKO_TIMEOUT_MS: z.coerce.number().int().positive(),
    DEMO_MODE: booleanFromEnv,
    DEMO_WALLET_ADDRESS: z
      .string()
      .optional()
      .transform((value) => (value && value.trim() !== "" ? value.trim() : undefined))
      .pipe(z.string().min(32).max(44).optional()),
    SOLANA_RPC_URL: httpsUrl,
    SOL_MINT: solanaAddress,
    JUPITER_API_BASE_URL: httpsUrl,
    JUPITER_API_KEY: optionalSecret,
    ANGLER_API_BASE_URL: httpsUrl,
    ANGLER_API_KEY: optionalSecret,
    APP_COMMIT: optionalSecret,
    UPSTREAM_TIMEOUT_MS: z.coerce.number().int().positive(),
    NETWORK_FEE_ESTIMATE_LAMPORTS: z.coerce.number().int().nonnegative(),
    DEFAULT_TOKEN_MINT: solanaAddress,
    THIN_LIQUIDITY_TRADE_SHARE: z
      .string()
      .regex(/^(0?\.\d*[1-9]\d*|1(\.0+)?)$/, "a decimal share above 0 and at most 1"),
    MARKET_PRICE_MAX_GAP_MINUTES: z.coerce.number().int().positive().max(MAX_WINDOW_GAP_MINUTES),
    QUOTE_ASSET_ADDRESSES: addressList,
    REPORT_MAX_TRADES: z.coerce.number().int().positive().max(MAX_REPORT_TRADES),
    REPORT_CONCURRENCY: z.coerce.number().int().positive().max(MAX_REPORT_CONCURRENCY),
    REPORT_CACHE_MAX_WALLETS: z.coerce.number().int().positive().max(MAX_REPORT_CACHE_WALLETS),
    SOL_FEE_POOL_FALLBACKS: z.coerce.number().int().positive().max(MAX_SOL_FEE_POOL_FALLBACKS),
    HEADLINE_CANDLE_PAGES: z.coerce.number().int().positive().max(MAX_HEADLINE_CANDLE_PAGES),
    HEADLINE_DEFAULT_MIN_IMPORTANCE: z.coerce.number().int().min(IMPORTANCE_MIN).max(IMPORTANCE_MAX),
    HEADLINE_DEFAULT_SIZE_USD: ruleSchema.shape.sizeUsd,
    HEADLINE_DEFAULT_HOLDING_MINUTES: z.coerce.number().int().positive(),
    HEADLINE_DEFAULT_MAX_COST_BPS: ruleSchema.shape.maxCostBps,
    HEADLINE_POLL_SECONDS: z.coerce.number().int().min(MIN_HEADLINE_POLL_SECONDS).max(MAX_HEADLINE_POLL_SECONDS),
    HEADLINE_POLL_LOOKBACK_MINUTES: z.coerce.number().int().positive().max(MAX_HEADLINE_POLL_LOOKBACK_MINUTES),
    HEADLINE_CACHE_MAX_TOKENS: z.coerce.number().int().positive().max(MAX_HEADLINE_CACHE_TOKENS),
    LATENCY_MAX_LOOKBACK_HOURS: z.coerce.number().int().positive().max(MAX_LATENCY_LOOKBACK_HOURS),
    GAUGE_HORIZON_MINUTES: z.coerce.number().int().positive().max(MAX_GAUGE_HORIZON_MINUTES),
    GAUGE_MIN_MOVE_BPS: decimalAbove(0, "a decimal above 0"),
    GAUGE_IMPORTANCE_BAND: z.coerce.number().int().nonnegative().max(MAX_PERCENT),
    GAUGE_LIQUIDITY_BAND: decimalAbove(1, "a decimal ratio above 1"),
    GAUGE_MAX_TOKENS: z.coerce.number().int().positive().max(MAX_GAUGE_TOKENS),
    GAUGE_MIN_SAMPLE: z.coerce.number().int().positive(),
    GAUGE_CACHE_MINUTES: z.coerce.number().int().positive(),
    GAUGE_MAX_CANDLE_CALLS: z.coerce.number().int().positive().max(MAX_GAUGE_CANDLE_CALLS),
    GAUGE_MAX_ITEMS_PER_TOKEN: z.coerce.number().int().positive().max(MAX_GAUGE_ITEMS_PER_TOKEN),
    GAUGE_LOOKBACK_DAYS: z.coerce.number().int().positive(),
    GAUGE_CANDLE_REACH_DAYS: z.coerce.number().int().positive().max(MAX_GAUGE_CANDLE_REACH_DAYS),
    GAUGE_DEMO_AGE_MINUTES: z.coerce.number().int().nonnegative(),
    GAUGE_FAILURE_CACHE_SECONDS: z.coerce.number().int().nonnegative(),
    GAUGE_CACHE_MAX_ENTRIES: z.coerce.number().int().positive().max(MAX_GAUGE_CACHE_ENTRIES),
    ...rateLimitEnvShape,
    ...swapEnvShape,
  })
  .refine((e) => e.GAUGE_MIN_SAMPLE <= e.GAUGE_MAX_CANDLE_CALLS, {
    path: ["GAUGE_MIN_SAMPLE"],
    message: "a sample can never reach a minimum above GAUGE_MAX_CANDLE_CALLS",
  })
  .refine((e) => e.GAUGE_LOOKBACK_DAYS <= e.GAUGE_CANDLE_REACH_DAYS, {
    path: ["GAUGE_LOOKBACK_DAYS"],
    message: "news older than the minute candles reach has no price",
  });

export type AppConfig = {
  coingecko: {
    apiKey: string | undefined;
    proBaseUrl: string;
    /** Keyless GeckoTerminal API. Only the fixture recorder uses it, and only when there is no key. */
    publicBaseUrl: string;
    /** Keyless Coingecko API for the endpoints outside `/onchain` (coin names). Only the fixture recorder uses it, and only when there is no key. */
    publicApiBaseUrl: string;
    network: string;
    cacheSeconds: number;
    timeoutMs: number;
  };
  demoMode: boolean;
  /** Empty means: read the wallet recorded in fixtures/manifest.json. */
  demoWalletAddress: string | undefined;
  solanaRpcUrl: string;
  solMint: string;
  jupiterApiBaseUrl: string;
  /** Optional: Jupiter serves the quote and swap endpoints without a key at a lower rate limit. */
  jupiterApiKey: string | undefined;
  /** Sending a signed swap and the priority fee Jupiter builds in. */
  swap: SwapSettings;
  /** The git commit the image was built from (set by the image build), shown by /api/health. */
  appCommit: string | undefined;
  angler: {
    baseUrl: string;
    /** Server only. Without it the news client has no live data: demo mode reads fixtures instead. */
    apiKey: string | undefined;
  };
  /** Limit for every server call to Jupiter, the Solana RPC and Angler. */
  upstreamTimeoutMs: number;
  /** Network fee the swap card shows before signing, in lamports. An estimate: the real fee is known only after the transaction lands. */
  networkFeeEstimateLamports: number;
  /** The token the spot screen opens with when the page has no `token` query parameter. */
  defaultTokenMint: string;
  /** Decimal string, so the report compares it with decimal.js and not with a float. */
  thinLiquidityTradeShare: string;
  marketPriceMaxGapMinutes: number;
  /** Stablecoins and SOL: the side of a swap that is not the token it is counted under. The report math holds no list. */
  quoteAssetAddresses: string[];
  report: {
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
  };
  headline: {
    /** Pages of 1000 minute candles one backtest reads, newest first. The span they cover depends on how often the pool trades. */
    candlePages: number;
    /** What the rule form starts with. */
    defaults: { minImportance: number; sizeUsd: string; holdingMinutes: number; maxCostBps: string };
    /** Seconds between two polls of an armed rule, counted from the end of the last one. */
    pollSeconds: number;
    /**
     * Angler's `from` filters on `published_at`, and a news item is ingested after it is published. A poll asks from this far
     * before its cursor, so an item published before the cursor and ingested after it is still read.
     */
    pollLookbackMinutes: number;
    /** Tokens whose pool, coin and guard inputs the arm routes keep in memory, for `COINGECKO_CACHE_SECONDS`. The token is the caller's. */
    cacheMaxTokens: number;
  };
  /** The "Am I late?" gauge on the swap card. */
  gauge: {
    /** The move of a past news item is its price change from publication to this many minutes later. */
    horizonMinutes: number;
    /** Decimal string. A past item that moved less than this many bps over the horizon has no move to be late for. */
    minMoveBps: string;
    /** A past item counts when its importance is within this many points of the newest item's. */
    importanceBand: number;
    /** Decimal ratio above 1. A token counts when its pool liquidity is within a factor of this of the card token's. */
    liquidityBand: string;
    /** Tokens one sample reads, the card token included. */
    maxTokens: number;
    /** Below this many past items the gauge says "not enough data". */
    minSample: number;
    /** How long a sample is kept. Coingecko terms: minutes, not days. */
    cacheMinutes: number;
    /** Minute-candle calls one sample may make. Items beyond it are not read. */
    maxCandleCalls: number;
    maxItemsPerToken: number;
    /** Days of news one sample reads. */
    lookbackDays: number;
    /** How far back Coingecko's minute candles reach. Live check, 8 December 2026: 3 candles at 60 days, none at 75. */
    candleReachDays: number;
    /** The recorder sets the demo's gauge time this many minutes after the ingest of the newest news of a demo token. */
    demoAgeMinutes: number;
    /** How long a failed read is kept, so a rate limit is not answered by a new burst of calls. */
    failureCacheSeconds: number;
    /** Reads kept in memory at most. */
    cacheMaxEntries: number;
  };
  /** Per-IP limit on the /api routes that spend upstream calls. */
  rateLimit: RateLimitSettings;
};

export function parseConfig(env: Record<string, string | undefined>): AppConfig {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => issue.path.join(".")).join(", ");
    throw new Error(`Invalid environment: ${fields}. See .env.example.`);
  }
  const e = parsed.data;
  return {
    coingecko: {
      apiKey: e.COINGECKO_API_KEY,
      proBaseUrl: e.COINGECKO_PRO_BASE_URL,
      publicBaseUrl: e.COINGECKO_PUBLIC_BASE_URL,
      publicApiBaseUrl: e.COINGECKO_PUBLIC_API_BASE_URL,
      network: e.COINGECKO_NETWORK,
      cacheSeconds: e.COINGECKO_CACHE_SECONDS,
      timeoutMs: e.COINGECKO_TIMEOUT_MS,
    },
    demoMode: e.DEMO_MODE || e.COINGECKO_API_KEY === undefined,
    demoWalletAddress: e.DEMO_WALLET_ADDRESS,
    solanaRpcUrl: e.SOLANA_RPC_URL,
    solMint: e.SOL_MINT,
    jupiterApiBaseUrl: e.JUPITER_API_BASE_URL,
    jupiterApiKey: e.JUPITER_API_KEY,
    swap: swapSettings(e),
    appCommit: e.APP_COMMIT,
    angler: { baseUrl: e.ANGLER_API_BASE_URL, apiKey: e.ANGLER_API_KEY },
    upstreamTimeoutMs: e.UPSTREAM_TIMEOUT_MS,
    networkFeeEstimateLamports: e.NETWORK_FEE_ESTIMATE_LAMPORTS,
    defaultTokenMint: e.DEFAULT_TOKEN_MINT,
    thinLiquidityTradeShare: e.THIN_LIQUIDITY_TRADE_SHARE,
    marketPriceMaxGapMinutes: e.MARKET_PRICE_MAX_GAP_MINUTES,
    quoteAssetAddresses: e.QUOTE_ASSET_ADDRESSES,
    report: {
      maxTrades: e.REPORT_MAX_TRADES,
      concurrency: e.REPORT_CONCURRENCY,
      cacheMaxWallets: e.REPORT_CACHE_MAX_WALLETS,
      solFeePoolFallbacks: e.SOL_FEE_POOL_FALLBACKS,
      latencyMaxLookbackHours: e.LATENCY_MAX_LOOKBACK_HOURS,
    },
    headline: {
      candlePages: e.HEADLINE_CANDLE_PAGES,
      defaults: {
        minImportance: e.HEADLINE_DEFAULT_MIN_IMPORTANCE,
        sizeUsd: e.HEADLINE_DEFAULT_SIZE_USD,
        holdingMinutes: e.HEADLINE_DEFAULT_HOLDING_MINUTES,
        maxCostBps: e.HEADLINE_DEFAULT_MAX_COST_BPS,
      },
      pollSeconds: e.HEADLINE_POLL_SECONDS,
      pollLookbackMinutes: e.HEADLINE_POLL_LOOKBACK_MINUTES,
      cacheMaxTokens: e.HEADLINE_CACHE_MAX_TOKENS,
    },
    gauge: {
      horizonMinutes: e.GAUGE_HORIZON_MINUTES,
      minMoveBps: e.GAUGE_MIN_MOVE_BPS,
      importanceBand: e.GAUGE_IMPORTANCE_BAND,
      liquidityBand: e.GAUGE_LIQUIDITY_BAND,
      maxTokens: e.GAUGE_MAX_TOKENS,
      minSample: e.GAUGE_MIN_SAMPLE,
      cacheMinutes: e.GAUGE_CACHE_MINUTES,
      maxCandleCalls: e.GAUGE_MAX_CANDLE_CALLS,
      maxItemsPerToken: e.GAUGE_MAX_ITEMS_PER_TOKEN,
      lookbackDays: e.GAUGE_LOOKBACK_DAYS,
      candleReachDays: e.GAUGE_CANDLE_REACH_DAYS,
      demoAgeMinutes: e.GAUGE_DEMO_AGE_MINUTES,
      failureCacheSeconds: e.GAUGE_FAILURE_CACHE_SECONDS,
      cacheMaxEntries: e.GAUGE_CACHE_MAX_ENTRIES,
    },
    rateLimit: rateLimitSettings(e),
  };
}

let cached: AppConfig | undefined;

export function getConfig(): AppConfig {
  cached ??= parseConfig(process.env);
  return cached;
}
