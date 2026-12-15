import { sampleAddress } from "@/tests/support/solana-samples";
import { describe, expect, it } from "vitest";
import { readEnvExample } from "@/tests/support/env-example";
import { gaugeEnv } from "@/tests/support/gauge-env";
import { scaledUiEnv } from "@/tests/support/scaled-ui-env";
import { spotEnv } from "@/tests/support/spot-env";
import { swapEnv } from "@/tests/support/swap-env";
import { rateLimitEnv } from "@/tests/support/rate-limit-env";
import { envSchema, parseConfig } from "./config";

const base = {
  COINGECKO_PRO_BASE_URL: "https://pro.example.test/api/v3",
  COINGECKO_PUBLIC_BASE_URL: "https://public.example.test/api/v2",
  COINGECKO_PUBLIC_API_BASE_URL: "https://public-api.example.test/api/v3",
  COINGECKO_NETWORK: "solana",
  COINGECKO_CACHE_SECONDS: "60",
  COINGECKO_MAX_CALLS_PER_MINUTE: "400",
  COINGECKO_TIMEOUT_MS: "10000",
  DEMO_WALLET_ADDRESS: "DemoWa11et1111111111111111111111111111111111",
  SOLANA_RPC_URL: "https://rpc.example.test",
  SOLANA_RPC_CONCURRENCY: "2",
  SOLANA_RPC_RETRIES: "2",
  SOLANA_RPC_RETRY_BASE_DELAY_MS: "1",
  SOLANA_RPC_READ_BUDGET_MS: "30000",
  SOLANA_RPC_MIN_INTERVAL_MS: "1",
  SOLANA_RPC_TRY_TIMEOUT_MS: "2000",
  SOLANA_FEE_CACHE_SECONDS: "86400",
  SOL_MINT: "So11111111111111111111111111111111111111112",
  JUPITER_API_BASE_URL: "https://jup.example.test/swap/v1",
  QUOTE_REFERENCE_USD: "1",
  QUOTE_REPEAT_BPS: "2",
  QUOTE_SHARE_SECONDS: "0",
  GITHUB_STARS_CACHE_SECONDS: "3600",
  ANGLER_API_BASE_URL: "https://angler.example.test",
  DEFAULT_TOKEN_MINT: "DemoToken1111111111111111111111111111111111",
  SWAP_QUOTE_MAX_AGE_SECONDS: "30",
  SWAP_COST_MEDIUM_BPS: "50",
  SWAP_COST_HIGH_BPS: "150",
  SWAP_SOL_RESERVE_LAMPORTS: "10000000",
  UPSTREAM_TIMEOUT_MS: "10000",
  PUBLIC_APP_URL: "https://app.example.test",
  NETWORK_FEE_ESTIMATE_LAMPORTS: "5000",
  THIN_LIQUIDITY_TRADE_SHARE: "0.01",
  MARKET_PRICE_MAX_GAP_MINUTES: "15",
  QUOTE_ASSET_ADDRESSES: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v, So11111111111111111111111111111111111111112",
  REPORT_MAX_TRADES: "200",
  REPORT_MAX_COINGECKO_CALLS: "120",
  REPORT_CONCURRENCY: "5",
  REPORT_CACHE_MAX_WALLETS: "50",
  REPORT_MIN_POOL_LIQUIDITY_USD: "1000",
  REPORT_MAX_PRICE_DEVIATION_BPS: "1000",
  SOL_FEE_POOL_FALLBACKS: "2",
  HEADLINE_NEWS_DAYS: "180",
  HEADLINE_NEWS_MAX_PAGES: "10",
  HEADLINE_MAX_COINGECKO_CALLS: "100",
  HEADLINE_CANDLE_CONCURRENCY: "5",
  HEADLINE_CHART_MARGIN_MINUTES: "30",
  HEADLINE_MIN_TRADES: "10",
  HEADLINE_RECORD_MAX_WINDOWS: "60",
  HEADLINE_STUDY_HORIZONS_MINUTES: "5,15,60",
  HEADLINE_STUDY_IMPORTANCE_BUCKETS: "45,60",
  HEADLINE_STUDY_PATH_STEP_MINUTES: "5",
  HEADLINE_LATE_ENTRY_MINUTES: "5",
  HEADLINE_RECEIVED_WITHIN_SECONDS: "60,300,3600",
  HEADLINE_MAX_TRADE_CHARTS: "60",
  HEADLINE_TABLE_MAX_ROWS: "100",
  LANDING_FEATURE_MIN_IMPORTANCE: "20,40",
  LANDING_FEATURE_HOLDING_MINUTES: "15,60,240",
  LANDING_FEATURE_MAX_BACKTESTS: "12",
  HEADLINE_DEFAULT_MIN_IMPORTANCE: "70",
  HEADLINE_DEFAULT_SIZE_USD: "1000",
  HEADLINE_DEFAULT_HOLDING_MINUTES: "60",
  HEADLINE_DEFAULT_MAX_COST_BPS: "50",
  HEADLINE_POLL_SECONDS: "30",
  HEADLINE_POLL_LOOKBACK_MINUTES: "30",
  HEADLINE_CACHE_MAX_TOKENS: "200",
  HEADLINE_MIN_COIN_CONFIDENCE: "0.91",
  HEADLINE_MIN_EQUITY_CONFIDENCE: "0.8",
  HEADLINE_SUGGESTED_TOKENS: "So11111111111111111111111111111111111111112",
  HEADLINE_SUGGESTED_CACHE_SECONDS: "3600",
  HEADLINE_BACKTEST_CACHE_SECONDS: "1800",
  HEADLINE_BACKTEST_CACHE_ENTRIES: "50",
  HEADLINE_WARM_AT_START: "false",
  HEADLINE_WARM_CONCURRENCY: "2",
  HEADLINE_WARM_DELAY_SECONDS: "0",
  HEADLINE_KEEP_WARM_RULES: "",
  HEADLINE_KEEP_WARM_UTC_HOURS: "6-10",
  HEADLINE_SUGGESTED_RETRY_SECONDS: "300",
  HEADLINE_CHIP_CONCURRENCY: "2",
  HEADLINE_CHIP_WAIT_MS: "500",
  HEADLINE_STOCK_PROFILE_MIN_IMPORTANCE: "20",
  RULE_LOCK_MEMO_PROGRAM: "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr",
  RULE_LOCK_MAX_PER_DAY: "200",
  RULE_LOCK_CONFIRM_SECONDS: "20",
  TOKENIZED_STOCKS: "",
  REPORT_LIMITED_CACHE_SECONDS: "15",
  REPORT_FEE_FILL_ROUNDS: "0",
  LATENCY_NEWS_CONCURRENCY: "2",
  LATENCY_NEWS_MAX_CALLS: "12",
  ...gaugeEnv,
  ...scaledUiEnv,
  ...spotEnv,
  ...swapEnv,
  ...rateLimitEnv,
};

describe("parseConfig", () => {
  it("runs in demo mode when no Coingecko key is set", () => {
    expect(parseConfig(base).demoMode).toBe(true);
  });

  it("leaves demo mode when a key is set, unless forced", () => {
    expect(parseConfig({ ...base, COINGECKO_API_KEY: "fake" }).demoMode).toBe(false);
    expect(parseConfig({ ...base, COINGECKO_API_KEY: "fake", DEMO_MODE: "true" }).demoMode).toBe(true);
  });

  it("reads the Jupiter key as optional and trims it", () => {
    expect(parseConfig(base).jupiterApiKey).toBeUndefined();
    expect(parseConfig({ ...base, JUPITER_API_KEY: " fake-key " }).jupiterApiKey).toBe("fake-key");
  });

  it.each(["SOL_MINT", "DEFAULT_TOKEN_MINT"])("requires a real Solana address for %s", (key) => {
    const lookAlike = "So1111111111111111111111111111111111111111l";
    expect(() => parseConfig({ ...base, [key]: lookAlike })).toThrowError(new RegExp(key));
    expect(() => parseConfig({ ...base, [key]: "x".repeat(40) })).toThrowError(new RegExp(key));
  });

  it("refuses a priority cap that cannot pay the lowest price at the lowest unit limit", () => {
    expect(() => parseConfig({ ...base, SWAP_PRIORITY_MAX_LAMPORTS: "3" })).toThrowError(/SWAP_PRIORITY_MAX_LAMPORTS/);
  });

  it("needs a positive upstream timeout", () => {
    expect(() => parseConfig({ ...base, UPSTREAM_TIMEOUT_MS: "0" })).toThrowError(/UPSTREAM_TIMEOUT_MS/);
  });

  it("treats an empty demo wallet as unset, so the recorded one is used", () => {
    expect(parseConfig({ ...base, DEMO_WALLET_ADDRESS: "" }).demoWalletAddress).toBeUndefined();
    expect(() => parseConfig({ ...base, DEMO_WALLET_ADDRESS: "short" })).toThrowError(/DEMO_WALLET_ADDRESS/);
  });

  it("reads the example wallets of the report page: none when blank, a list of addresses otherwise, never a wrong one", () => {
    const [a, b, c, d] = [1, 2, 3, 4].map(sampleAddress) as [string, string, string, string];
    const examples = (value: string) => parseConfig({ ...base, REPORT_EXAMPLE_WALLETS: value }).report.exampleWallets;
    expect(examples("")).toEqual([]);
    expect(examples(` ${a} , Majors swing trader:${b} `)).toEqual([
      { label: null, address: a },
      { label: "Majors swing trader", address: b },
    ]);
    expect(() => examples(`${a},not-an-address`)).toThrowError(/REPORT_EXAMPLE_WALLETS/);
    expect(() => examples(`Bot:not-an-address`)).toThrowError(/REPORT_EXAMPLE_WALLETS/);
    expect(() => examples([a, b, c, d].join(","))).toThrowError(/REPORT_EXAMPLE_WALLETS/);
  });

  it("names the invalid fields without printing their values", () => {
    expect(() => parseConfig({ ...base, SOLANA_RPC_URL: "secret-not-a-url" })).toThrowError(/SOLANA_RPC_URL/);
    expect(() => parseConfig({ ...base, SOLANA_RPC_URL: "secret-not-a-url" })).not.toThrowError(/secret/);
  });

  it.each(["COINGECKO_PRO_BASE_URL", "COINGECKO_PUBLIC_BASE_URL", "SOLANA_RPC_URL", "JUPITER_API_BASE_URL"])(
    "requires https for %s",
    (key) => {
      expect(() => parseConfig({ ...base, [key]: "http://plain.example.test" })).toThrowError(new RegExp(key));
    },
  );

  it.each(["0.01", "0.5", "1", "1.0", ".5"])("accepts the thin-liquidity share %s", (share) => {
    expect(parseConfig({ ...base, THIN_LIQUIDITY_TRADE_SHARE: share }).thinLiquidityTradeShare).toBe(share);
  });

  it.each(["0", "0.0", ".0", "1.5", "-0.1", "abc"])("rejects the thin-liquidity share %s", (share) => {
    expect(() => parseConfig({ ...base, THIN_LIQUIDITY_TRADE_SHARE: share })).toThrowError(/THIN_LIQUIDITY/);
  });
});

describe("MARKET_PRICE_MAX_GAP_MINUTES", () => {
  it("keeps the candle window of 2 x gap + 1 within the OHLCV limit of 1000", () => {
    expect(parseConfig({ ...base, MARKET_PRICE_MAX_GAP_MINUTES: "499" }).marketPriceMaxGapMinutes).toBe(499);
    expect(() => parseConfig({ ...base, MARKET_PRICE_MAX_GAP_MINUTES: "500" })).toThrowError(/MARKET_PRICE_MAX_GAP/);
    expect(() => parseConfig({ ...base, MARKET_PRICE_MAX_GAP_MINUTES: "0" })).toThrowError(/MARKET_PRICE_MAX_GAP/);
  });

  it("needs a positive timeout", () => {
    expect(() => parseConfig({ ...base, COINGECKO_TIMEOUT_MS: "0" })).toThrowError(/COINGECKO_TIMEOUT_MS/);
  });
});

describe("report settings", () => {
  it("reads the quote assets as a trimmed list of addresses", () => {
    expect(parseConfig(base).quoteAssetAddresses).toEqual([
      "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
      "So11111111111111111111111111111111111111112",
    ]);
    expect(() => parseConfig({ ...base, QUOTE_ASSET_ADDRESSES: "not-an-address" })).toThrowError(/QUOTE_ASSET/);
  });

  it("needs at least one quote asset", () => {
    expect(() => parseConfig({ ...base, QUOTE_ASSET_ADDRESSES: "" })).toThrowError(/QUOTE_ASSET/);
    expect(() => parseConfig({ ...base, QUOTE_ASSET_ADDRESSES: " , " })).toThrowError(/QUOTE_ASSET/);
  });

  it("bounds the limits, so a typo cannot start thousands of requests", () => {
    expect(parseConfig({ ...base, REPORT_MAX_TRADES: "2000", REPORT_CONCURRENCY: "20" }).report.maxTrades).toBe(2000);
    expect(() => parseConfig({ ...base, REPORT_MAX_TRADES: "2001" })).toThrowError(/REPORT_MAX_TRADES/);
    expect(() => parseConfig({ ...base, REPORT_CONCURRENCY: "21" })).toThrowError(/REPORT_CONCURRENCY/);
    expect(() => parseConfig({ ...base, REPORT_CACHE_MAX_WALLETS: "501" })).toThrowError(/REPORT_CACHE_MAX_WALLETS/);
    expect(() => parseConfig({ ...base, SOL_FEE_POOL_FALLBACKS: "6" })).toThrowError(/SOL_FEE_POOL_FALLBACKS/);
  });

  it("reads the market-price reliability limits and rejects a limit of zero or a text", () => {
    const report = parseConfig({
      ...base,
      REPORT_MIN_POOL_LIQUIDITY_USD: "2500.5",
      REPORT_MAX_PRICE_DEVIATION_BPS: "750",
    }).report;
    expect(report).toMatchObject({ minPoolLiquidityUsd: "2500.5", maxPriceDeviationBps: 750 });
    for (const bad of ["0", "0.0", "-1", "abc", "1e3"]) {
      expect(() => parseConfig({ ...base, REPORT_MIN_POOL_LIQUIDITY_USD: bad })).toThrowError(/REPORT_MIN_POOL/);
    }
    for (const bad of ["0", "100001", "1.5", "abc"]) {
      expect(() => parseConfig({ ...base, REPORT_MAX_PRICE_DEVIATION_BPS: bad })).toThrowError(/REPORT_MAX_PRICE/);
    }
  });

  it("needs positive limits", () => {
    expect(() => parseConfig({ ...base, REPORT_MAX_TRADES: "0" })).toThrowError(/REPORT_MAX_TRADES/);
    expect(() => parseConfig({ ...base, REPORT_CONCURRENCY: "0" })).toThrowError(/REPORT_CONCURRENCY/);
    expect(() => parseConfig({ ...base, REPORT_CACHE_MAX_WALLETS: "0" })).toThrowError(/REPORT_CACHE_MAX_WALLETS/);
    expect(() => parseConfig({ ...base, SOL_FEE_POOL_FALLBACKS: "0" })).toThrowError(/SOL_FEE_POOL_FALLBACKS/);
  });
});

describe("gauge settings", () => {
  it.each([
    [
      "a horizon whose candle window needs more than one OHLCV call",
      { GAUGE_HORIZON_MINUTES: "500" },
      /GAUGE_HORIZON_MINUTES/,
    ],
    ["a liquidity band that holds no other token", { GAUGE_LIQUIDITY_BAND: "1" }, /GAUGE_LIQUIDITY_BAND/],
    ["a minimum sample the candle calls can never reach", { GAUGE_MIN_SAMPLE: "61" }, /GAUGE_MIN_SAMPLE/],
    ["news older than the candles reach", { GAUGE_LOOKBACK_DAYS: "61" }, /GAUGE_LOOKBACK_DAYS/],
  ])("refuses %s", (_name, env, message) => {
    expect(() => parseConfig({ ...base, ...env })).toThrowError(message);
  });

  it("accepts a minimum sample equal to the candle calls", () => {
    expect(parseConfig({ ...base, GAUGE_MIN_SAMPLE: "60" }).gauge.minSample).toBe(60);
  });
});

describe("rate limit settings", () => {
  it("reads an empty client IP header as none and refuses a name that would break every request", () => {
    expect(parseConfig(base).rateLimit.clientIpHeader).toBeUndefined();
    expect(parseConfig({ ...base, RATE_LIMIT_CLIENT_IP_HEADER: " cf-connecting-ip " }).rateLimit.clientIpHeader).toBe(
      "cf-connecting-ip",
    );
    expect(() => parseConfig({ ...base, RATE_LIMIT_CLIENT_IP_HEADER: "x forwarded" })).toThrowError(
      /RATE_LIMIT_CLIENT_IP_HEADER/,
    );
  });
});

describe(".env.example", () => {
  it("parses with the config schema", () => {
    expect(() => parseConfig(readEnvExample())).not.toThrow();
  });

  it("holds exactly the keys of the config schema", () => {
    expect(Object.keys(readEnvExample()).sort()).toEqual(Object.keys(envSchema.shape).sort());
  });
});
