import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseConfig } from "./config";

const base = {
  COINGECKO_PRO_BASE_URL: "https://pro.example.test/api/v3",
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

describe(".env.example", () => {
  it("parses with the config schema", () => {
    const text = readFileSync(fileURLToPath(new URL("../.env.example", import.meta.url)), "utf8");
    const env = Object.fromEntries(
      text
        .split("\n")
        .filter((line) => /^[A-Z_]+=/.test(line))
        .map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]),
    );
    expect(() => parseConfig(env)).not.toThrow();
  });

  it("rejects a zero thin-liquidity share and a non-https RPC URL", () => {
    expect(() => parseConfig({ ...base, THIN_LIQUIDITY_TRADE_SHARE: "0.0" })).toThrowError(/THIN_LIQUIDITY/);
    expect(() => parseConfig({ ...base, SOLANA_RPC_URL: "http://rpc.example.test" })).toThrowError(/SOLANA_RPC_URL/);
  });
});
