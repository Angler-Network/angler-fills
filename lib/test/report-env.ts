import { gaugeEnv } from "./gauge-env";
import { scaledUiEnv } from "./scaled-ui-env";
import { spotEnv } from "./spot-env";
import { swapEnv } from "./swap-env";
import { rateLimitEnv } from "./rate-limit-env";

/** A complete environment for the report tests. Every value is fake. Without a Coingecko key the app is in demo mode. */
export const REPORT_USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const REPORT_SOL = "So11111111111111111111111111111111111111112";

export const reportEnv = {
  COINGECKO_PRO_BASE_URL: "https://pro.example.test/api/v3",
  COINGECKO_PUBLIC_BASE_URL: "https://public.example.test/api/v2",
  COINGECKO_PUBLIC_API_BASE_URL: "https://public-api.example.test/api/v3",
  COINGECKO_NETWORK: "solana",
  COINGECKO_CACHE_SECONDS: "60",
  COINGECKO_TIMEOUT_MS: "10000",
  DEMO_WALLET_ADDRESS: "DemoWa11et1111111111111111111111111111111111",
  SOLANA_RPC_URL: "https://rpc.example.test/?api-key=SECRET",
  SOLANA_RPC_CONCURRENCY: "2",
  SOLANA_RPC_RETRIES: "2",
  SOLANA_RPC_RETRY_BASE_DELAY_MS: "1",
  SOLANA_RPC_READ_BUDGET_MS: "30000",
  SOLANA_RPC_MIN_INTERVAL_MS: "1",
  SOLANA_RPC_TRY_TIMEOUT_MS: "2000",
  SOLANA_FEE_CACHE_SECONDS: "86400",
  SOL_MINT: REPORT_SOL,
  JUPITER_API_BASE_URL: "https://jup.example.test/swap/v1",
  ANGLER_API_BASE_URL: "https://angler.example.test",
  DEFAULT_TOKEN_MINT: REPORT_SOL,
  SWAP_QUOTE_MAX_AGE_SECONDS: "30",
  UPSTREAM_TIMEOUT_MS: "2500",
  NETWORK_FEE_ESTIMATE_LAMPORTS: "5000",
  THIN_LIQUIDITY_TRADE_SHARE: "0.01",
  MARKET_PRICE_MAX_GAP_MINUTES: "15",
  QUOTE_ASSET_ADDRESSES: `${REPORT_USDC},${REPORT_SOL}`,
  REPORT_MAX_TRADES: "200",
  REPORT_CONCURRENCY: "2",
  REPORT_CACHE_MAX_WALLETS: "50",
  REPORT_MIN_POOL_LIQUIDITY_USD: "1000",
  REPORT_MAX_PRICE_DEVIATION_BPS: "1000",
  SOL_FEE_POOL_FALLBACKS: "2",
  HEADLINE_CANDLE_PAGES: "3",
  HEADLINE_DEFAULT_MIN_IMPORTANCE: "70",
  HEADLINE_DEFAULT_SIZE_USD: "1000",
  HEADLINE_DEFAULT_HOLDING_MINUTES: "60",
  HEADLINE_DEFAULT_MAX_COST_BPS: "50",
  HEADLINE_POLL_SECONDS: "30",
  HEADLINE_POLL_LOOKBACK_MINUTES: "30",
  HEADLINE_CACHE_MAX_TOKENS: "200",
  HEADLINE_MIN_COIN_CONFIDENCE: "0.91",
  REPORT_LIMITED_CACHE_SECONDS: "15",
  LATENCY_NEWS_CONCURRENCY: "2",
  LATENCY_NEWS_MAX_CALLS: "12",
  ...gaugeEnv,
  ...scaledUiEnv,
  ...spotEnv,
  ...swapEnv,
  ...rateLimitEnv,
};
