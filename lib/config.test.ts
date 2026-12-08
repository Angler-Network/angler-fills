import { describe, expect, it } from "vitest";
import { parseConfig } from "./config";

const base = {
  COINGECKO_PRO_BASE_URL: "https://pro.example.test/api/v3",
  COINGECKO_PUBLIC_BASE_URL: "https://public.example.test/api/v2",
  COINGECKO_NETWORK: "solana",
  COINGECKO_CACHE_SECONDS: "60",
  DEMO_WALLET_ADDRESS: "DemoWa11et1111111111111111111111111111111111",
  SOLANA_RPC_URL: "https://rpc.example.test",
  JUPITER_API_BASE_URL: "https://jup.example.test/swap/v1",
  THIN_LIQUIDITY_TRADE_SHARE: "0.01",
  MARKET_PRICE_MAX_GAP_MINUTES: "15",
};

describe("parseConfig", () => {
  it("runs in demo mode when no Coingecko key is set", () => {
    expect(parseConfig(base).demoMode).toBe(true);
  });

  it("leaves demo mode when a key is set, unless forced", () => {
    expect(parseConfig({ ...base, COINGECKO_API_KEY: "fake" }).demoMode).toBe(false);
    expect(parseConfig({ ...base, COINGECKO_API_KEY: "fake", DEMO_MODE: "true" }).demoMode).toBe(true);
  });

  it("names the invalid fields without printing their values", () => {
    expect(() => parseConfig({ ...base, SOLANA_RPC_URL: "secret-not-a-url" })).toThrowError(/SOLANA_RPC_URL/);
    expect(() => parseConfig({ ...base, SOLANA_RPC_URL: "secret-not-a-url" })).not.toThrowError(/secret/);
  });
});
