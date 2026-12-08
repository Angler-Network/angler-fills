import { describe, expect, it } from "vitest";
import type { Pool, PoolToken } from "@/lib/coingecko/pool";
import { type AppConfig, parseConfig } from "@/lib/config";
import { reportEnv } from "@/lib/test/report-env";
import { sampleAddress } from "@/lib/test/solana-samples";
import type { Recorder } from "./recorder";
import { pickScreenTokens } from "./spot";

const DEFAULT = sampleAddress(1);
const config: AppConfig = parseConfig({ ...reportEnv, DEFAULT_TOKEN_MINT: DEFAULT });

function token(seed: number, symbol: string): PoolToken {
  return { address: sampleAddress(seed), symbol, name: symbol, decimals: 6 };
}

function pool(base: PoolToken, quote: PoolToken): Pool {
  return {
    address: sampleAddress(100 + Number(base.symbol.length)),
    name: `${base.symbol} / ${quote.symbol}`,
    dex: undefined,
    baseToken: base,
    quoteToken: quote,
    baseTokenPriceUsd: null,
    quoteTokenPriceUsd: null,
    reserveInUsd: null,
    volumeH24Usd: null,
    createdAt: null,
  };
}

function recorderReturning(pools: Pool[]): Recorder {
  return {
    source: "geckoterminal-public",
    requestCount: () => 0,
    fetch: () => Promise.reject(new Error("not used")),
    save: () => Promise.resolve(),
    record: <T>() => Promise.resolve(pools as T),
  };
}

describe("pickScreenTokens", () => {
  const defaultToken = token(1, "DEF");
  const top = [pool(token(2, "AAA"), token(9, "USD")), pool(defaultToken, token(9, "USD"))];

  it("puts the default token first, named by its own pools, and does not repeat it", async () => {
    const picked = await pickScreenTokens(recorderReturning([pool(token(9, "USD"), defaultToken)]), config, top);
    expect(picked.map((entry) => entry.token.symbol)).toEqual(["DEF", "AAA"]);
    expect(picked[0]?.pickedBy).toMatch(/DEFAULT_TOKEN_MINT/);
  });

  it("fails when Coingecko lists no pool for the default token", async () => {
    await expect(pickScreenTokens(recorderReturning([]), config, top)).rejects.toThrow(/DEFAULT_TOKEN_MINT/);
  });
});
