import "server-only";
import { z } from "zod";
import { addressList, solanaAddress } from "@/lib/config/address-list";
import { MAX_WINDOW_GAP_MINUTES } from "@/lib/coingecko/endpoints/ohlcv";
import { gaugeEnvShape, type GaugeSettings, gaugeSettings } from "@/lib/late-gauge/env";
import { headlineEnvShape, type HeadlineSettings, headlineSettings } from "@/lib/headline/env";
import { landingEnvShape, type LandingSettings, landingSettings } from "@/lib/landing/env";
import { ruleLockEnvShape, type RuleLockSettings, ruleLockSettings } from "@/lib/headline/rule-lock/env";
import { rateLimitEnvShape, rateLimitSettings } from "@/lib/rate-limit/env";
import type { RateLimitSettings } from "@/lib/rate-limit/request-limit";
import {
  booleanFromEnv,
  nonNegativeInt,
  optionalText,
  positiveDecimalText,
  positiveInt,
  positiveIntMax,
} from "@/lib/config/env-parsers";
import { reportEnvShape, type ReportSettings, reportSettings } from "@/lib/report/env";
import { type SolanaRpcSettings, solanaRpcEnvShape, solanaRpcSettings } from "@/lib/solana/env";
import { type ScaledUiSettings, scaledUiEnvShape, scaledUiSettings } from "@/lib/solana/scaled-ui/scaled-ui-env";
import { type SpotSettings, spotEnvShape, spotSettings } from "@/lib/spot/env";
import { type SwapSettings, swapEnvShape, swapSettings } from "@/lib/swap/env";
import { priorityCap } from "@/lib/swap/limits";

const DEFAULT_CACHE_MAX_ENTRIES = 500;
/** Pro plan: 500 calls a minute, shared with the other apps on the key. */
const MAX_COINGECKO_CALLS_PER_MINUTE = 500;

/** A day: the star count is a glance figure, never worth more than one read an hour. */
const MAX_GITHUB_STARS_CACHE_SECONDS = 86_400;
/** A quote older than a minute is no longer one a swap should go out on. */
const MAX_QUOTE_SHARE_SECONDS = 60;
const httpsUrl = z.url({ protocol: /^https$/ });
const webUrl = z.url({ protocol: /^https?$/ });

export const envSchema = z
  .object({
    COINGECKO_API_KEY: optionalText,
    COINGECKO_PRO_BASE_URL: httpsUrl,
    COINGECKO_PUBLIC_BASE_URL: httpsUrl,
    COINGECKO_PUBLIC_API_BASE_URL: httpsUrl,
    COINGECKO_NETWORK: z.string().min(1),
    COINGECKO_CACHE_SECONDS: nonNegativeInt,
    COINGECKO_CACHE_MAX_ENTRIES: positiveInt.default(DEFAULT_CACHE_MAX_ENTRIES),
    COINGECKO_MAX_CALLS_PER_MINUTE: positiveIntMax(MAX_COINGECKO_CALLS_PER_MINUTE),
    COINGECKO_TIMEOUT_MS: positiveInt,
    DEMO_MODE: booleanFromEnv,
    DEMO_WALLET_ADDRESS: optionalText.pipe(z.string().min(32).max(44).optional()),
    SOLANA_RPC_URL: httpsUrl,
    SOL_MINT: solanaAddress,
    JUPITER_API_BASE_URL: httpsUrl,
    JUPITER_API_KEY: optionalText,
    QUOTE_REFERENCE_USD: positiveDecimalText,
    QUOTE_REPEAT_BPS: positiveDecimalText,
    QUOTE_SHARE_SECONDS: nonNegativeInt.max(MAX_QUOTE_SHARE_SECONDS),
    ANGLER_API_BASE_URL: httpsUrl,
    ANGLER_API_KEY: optionalText,
    APP_COMMIT: optionalText,
    DEMO_VIDEO_URL: optionalText.pipe(httpsUrl.optional()),
    GITHUB_STARS_CACHE_SECONDS: nonNegativeInt.max(MAX_GITHUB_STARS_CACHE_SECONDS),
    PUBLIC_APP_URL: webUrl,
    UPSTREAM_TIMEOUT_MS: positiveInt,
    NETWORK_FEE_ESTIMATE_LAMPORTS: nonNegativeInt,
    DEFAULT_TOKEN_MINT: solanaAddress,
    THIN_LIQUIDITY_TRADE_SHARE: z
      .string()
      .regex(/^(0?\.\d*[1-9]\d*|1(\.0+)?)$/, "a decimal share above 0 and at most 1"),
    MARKET_PRICE_MAX_GAP_MINUTES: positiveIntMax(MAX_WINDOW_GAP_MINUTES),
    QUOTE_ASSET_ADDRESSES: addressList,
    ...reportEnvShape,
    ...headlineEnvShape,
    ...landingEnvShape,
    ...ruleLockEnvShape,
    ...gaugeEnvShape,
    ...scaledUiEnvShape,
    ...spotEnvShape,
    ...rateLimitEnvShape,
    ...solanaRpcEnvShape,
    ...swapEnvShape,
  })
  .refine((e) => e.GAUGE_MIN_SAMPLE <= e.GAUGE_MAX_CANDLE_CALLS, {
    path: ["GAUGE_MIN_SAMPLE"],
    message: "a sample can never reach a minimum above GAUGE_MAX_CANDLE_CALLS",
  })
  .refine(
    (e) =>
      priorityCap(e.SWAP_PRIORITY_MAX_LAMPORTS, e.SWAP_COMPUTE_MIN_UNITS) >= BigInt(e.SWAP_PRIORITY_MIN_MICROLAMPORTS),
    {
      path: ["SWAP_PRIORITY_MAX_LAMPORTS"],
      message: "the priority cap at the minimum unit limit is below the minimum price",
    },
  )
  .refine((e) => e.GAUGE_LOOKBACK_DAYS <= e.GAUGE_CANDLE_REACH_DAYS, {
    path: ["GAUGE_LOOKBACK_DAYS"],
    message: "news older than the days the gauge reads candles for has no price",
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
    /** Answers kept in the server cache; the oldest goes first when full. */
    cacheMaxEntries: number;
    timeoutMs: number;
    /** Live calls with the key, all routes together, in any minute. Over it a route answers 429 and makes no call. */
    maxCallsPerMinute: number;
  };
  demoMode: boolean;
  /** Empty means: read the wallet recorded in fixtures/manifest.json. */
  demoWalletAddress: string | undefined;
  solanaRpcUrl: string;
  /** How the server reads transactions from the RPC: concurrency, retries, budget and the fee cache. */
  solanaRpc: SolanaRpcSettings;
  solMint: string;
  jupiterApiBaseUrl: string;
  /** Optional: Jupiter serves the quote and swap endpoints without a key at a lower rate limit. */
  jupiterApiKey: string | undefined;
  /** USD of the reference quote a swap's cost is measured against: small enough to move no pool. A decimal text. */
  quoteReferenceUsd: string;
  /** How far two Jupiter quotes of the same pair a few seconds apart differ, in bps: carried in the backtest answer as `cost.repeatBps`. */
  quoteRepeatBps: string;
  /** How long one Jupiter answer serves every identical quote request: the backtest, the swap card and an armed rule. 0 shares none. */
  quoteShareSeconds: number;
  /** Confirming and sending a swap, and the limits and priority fee of the transaction we build. */
  swap: SwapSettings;
  /** The git commit the image was built from (set by the image build), shown by /api/health. */
  appCommit: string | undefined;
  /** The published demo video: the footer links it only when set. */
  demoVideoUrl: string | undefined;
  /** Seconds the repository's star count is kept between reads of GitHub's API; 0 reads none. */
  githubStarsCacheSeconds: number;
  /** The public address of this deployment: the base of canonical links, link previews, the sitemap and llms.txt. */
  publicAppUrl: string;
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
  report: ReportSettings;
  headline: HeadlineSettings;
  /** The rule the landing page features. */
  landing: LandingSettings;
  /** The memo that fixes a backtest rule on chain before its result is built. */
  ruleLock: RuleLockSettings;
  gauge: GaugeSettings;
  scaledUi: ScaledUiSettings;
  spot: SpotSettings;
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
      cacheMaxEntries: e.COINGECKO_CACHE_MAX_ENTRIES,
      timeoutMs: e.COINGECKO_TIMEOUT_MS,
      maxCallsPerMinute: e.COINGECKO_MAX_CALLS_PER_MINUTE,
    },
    demoMode: e.DEMO_MODE || e.COINGECKO_API_KEY === undefined,
    demoWalletAddress: e.DEMO_WALLET_ADDRESS,
    solanaRpcUrl: e.SOLANA_RPC_URL,
    solanaRpc: solanaRpcSettings(e),
    solMint: e.SOL_MINT,
    jupiterApiBaseUrl: e.JUPITER_API_BASE_URL,
    jupiterApiKey: e.JUPITER_API_KEY,
    quoteReferenceUsd: e.QUOTE_REFERENCE_USD,
    quoteRepeatBps: e.QUOTE_REPEAT_BPS,
    quoteShareSeconds: e.QUOTE_SHARE_SECONDS,
    swap: swapSettings(e),
    appCommit: e.APP_COMMIT,
    demoVideoUrl: e.DEMO_VIDEO_URL,
    githubStarsCacheSeconds: e.GITHUB_STARS_CACHE_SECONDS,
    publicAppUrl: e.PUBLIC_APP_URL,
    angler: { baseUrl: e.ANGLER_API_BASE_URL, apiKey: e.ANGLER_API_KEY },
    upstreamTimeoutMs: e.UPSTREAM_TIMEOUT_MS,
    networkFeeEstimateLamports: e.NETWORK_FEE_ESTIMATE_LAMPORTS,
    defaultTokenMint: e.DEFAULT_TOKEN_MINT,
    thinLiquidityTradeShare: e.THIN_LIQUIDITY_TRADE_SHARE,
    marketPriceMaxGapMinutes: e.MARKET_PRICE_MAX_GAP_MINUTES,
    quoteAssetAddresses: e.QUOTE_ASSET_ADDRESSES,
    report: reportSettings(e),
    headline: headlineSettings(e),
    landing: landingSettings(e),
    ruleLock: ruleLockSettings(e),
    gauge: gaugeSettings(e),
    scaledUi: scaledUiSettings(e),
    spot: spotSettings(e),
    rateLimit: rateLimitSettings(e),
  };
}

let cached: AppConfig | undefined;

export function getConfig(): AppConfig {
  cached ??= parseConfig(process.env);
  return cached;
}
