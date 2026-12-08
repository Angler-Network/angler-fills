/** A complete environment for the report tests. Every value is fake. Without a Coingecko key the app is in demo mode. */
export const REPORT_USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const REPORT_SOL = "So11111111111111111111111111111111111111112";

export const reportEnv = {
  COINGECKO_PRO_BASE_URL: "https://pro.example.test/api/v3",
  COINGECKO_PUBLIC_BASE_URL: "https://public.example.test/api/v2",
  COINGECKO_NETWORK: "solana",
  COINGECKO_CACHE_SECONDS: "60",
  COINGECKO_TIMEOUT_MS: "10000",
  DEMO_WALLET_ADDRESS: "DemoWa11et1111111111111111111111111111111111",
  SOLANA_RPC_URL: "https://rpc.example.test/?api-key=SECRET",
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
  SOL_FEE_POOL_FALLBACKS: "2",
  LATENCY_MAX_LOOKBACK_HOURS: "24",
};
