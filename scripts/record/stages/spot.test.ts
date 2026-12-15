import { describe, expect, it } from "vitest";
import type { Pool, PoolToken } from "@/lib/coingecko/endpoints/pool";
import { type AppConfig, parseConfig } from "@/lib/config/config";
import { reportEnv } from "@/tests/support/report-env";
import { sampleAddress } from "@/tests/support/solana-samples";
import type { Recorder } from "../recorder";
import { pickScreenTokens, pickSpotTokens } from "./spot";

const DEFAULT = sampleAddress(1);
const config: AppConfig = parseConfig({ ...reportEnv, DEFAULT_TOKEN_MINT: DEFAULT });

function token(seed: number, symbol: string, coingeckoCoinId: string | undefined = symbol.toLowerCase()): PoolToken {
  return { address: sampleAddress(seed), symbol, name: symbol, decimals: 6, coingeckoCoinId };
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
    transactionsH24: null,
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

describe("pickSpotTokens", () => {
  it("keeps only tokens Coingecko links to a listed coin, so a look-alike with a top pool is left out", () => {
    const lookAlike = { ...token(3, "ՍЅᎠТ"), coingeckoCoinId: undefined };
    const pools = [pool(lookAlike, token(9, "USD")), pool(token(2, "AAA"), token(9, "USD"))];
    expect(pickSpotTokens(pools).map((entry) => entry.symbol)).toEqual(["AAA"]);
  });
});
