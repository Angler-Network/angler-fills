import { describe, expect, it } from "vitest";
import type { PoolView } from "./api";
import { searchTokens } from "./search-tokens";

const SOL = "So11111111111111111111111111111111111111112";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const BONK = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
const FAKE = "FakeBonk11111111111111111111111111111111111";
const QUOTES = new Set([SOL, USDC]);
const RULE = { maxLiquidityToVolume: "100", activeTradeShare: "0.25" };

const token = (address: string, symbol: string, listed = true) => ({
  address,
  symbol,
  name: symbol,
  ...(listed ? { coingeckoCoinId: symbol.toLowerCase() } : {}),
});
function pool(
  address: string,
  base: PoolView["baseToken"],
  quote: PoolView["baseToken"],
  reserve: string,
  basePrice: string,
  trades?: number,
  volume: string | null = null,
): PoolView {
  return {
    address,
    name: `${base.symbol} / ${quote.symbol}`,
    baseToken: base,
    quoteToken: quote,
    baseTokenPriceUsd: basePrice,
    quoteTokenPriceUsd: "1",
    reserveInUsd: reserve,
    volumeH24Usd: volume,
    ...(trades === undefined ? {} : { transactionsH24: trades }),
    createdAt: null,
  };
}

describe("searchTokens", () => {
  it("makes one entry per token, priced in its main pool, with the liquidity of all its pools, most liquid first", () => {
    const pools = [
      pool("p1", token(BONK, "Bonk"), token(SOL, "SOL"), "1000", "0.00002", 5),
      pool("p2", token(BONK, "Bonk"), token(USDC, "USDC"), "9000", "0.00003", 50),
      pool("p3", token(FAKE, "Bonk", false), token(SOL, "SOL"), "50", "7"),
    ];
    expect(searchTokens(pools, "bonk", QUOTES, RULE)).toMatchObject([
      { address: BONK, symbol: "Bonk", priceUsd: "0.00003", liquidityUsd: "10000", listed: true, pools: 2 },
      { address: FAKE, symbol: "Bonk", priceUsd: "7", liquidityUsd: "50", listed: false, pools: 1 },
    ]);
    // Picking a token opens its most liquid pool.
    expect(searchTokens(pools, "bonk", QUOTES, RULE).map((found) => found.pool.address)).toEqual(["p2", "p3"]);
  });

  it("opens the main pool of the page's rule, never a pool whose liquidity is not credible, however large", () => {
    const pools = [
      pool("inflated", token(BONK, "Bonk"), token(SOL, "SOL"), "1640000000", "9", 900, "7700000"),
      pool("real", token(BONK, "Bonk"), token(USDC, "USDC"), "189000", "0.00003", 40, "800000"),
    ];
    const [found] = searchTokens(pools, "bonk", QUOTES, RULE);
    expect(found?.pool.address).toBe("real");
    expect(found?.priceUsd).toBe("0.00003");
    expect(found?.liquidityUsd).toBe("189000");
  });

  it("adds the reserves exactly, and has no liquidity when no pool has a reserve", () => {
    const pools = [
      pool("p1", token(BONK, "Bonk"), token(SOL, "SOL"), "0.1", "1"),
      pool("p2", token(BONK, "Bonk"), token(USDC, "USDC"), "0.2", "1"),
    ];
    expect(searchTokens(pools, "bonk", QUOTES, RULE)[0]?.liquidityUsd).toBe("0.3");
    const unknown = { ...pool("p3", token(FAKE, "Fake"), token(SOL, "SOL"), "1", "1"), reserveInUsd: null };
    expect(searchTokens([unknown], "fake", QUOTES, RULE)[0]?.liquidityUsd).toBeNull();
  });

  it("carries the logo of the token it lists, and none for a token without one", () => {
    const logo = "https://coin-images.example/bonk.png";
    const pools = [
      pool("p1", { ...token(BONK, "Bonk"), imageUrl: logo }, token(SOL, "SOL"), "1000", "1"),
      pool("p2", token(FAKE, "Fake"), token(SOL, "SOL"), "10", "1"),
    ];
    expect(searchTokens(pools, "k", QUOTES, RULE).map((found) => [found.address, found.imageUrl])).toEqual([
      [BONK, logo],
      [FAKE, undefined],
    ]);
  });

  it("takes the side that is no quote asset, whichever side it is on", () => {
    const flipped = pool("p1", token(SOL, "SOL"), token(BONK, "Bonk"), "1000", "150");
    const [found] = searchTokens([flipped], "bonk", QUOTES, RULE);
    expect(found).toMatchObject({ address: BONK, priceUsd: "1" });
  });

  it("takes the side that matches the text when both or neither side is a quote asset", () => {
    const both = pool("p1", token(USDC, "USDC"), token(SOL, "SOL"), "1000", "1");
    expect(searchTokens([both], "sol", QUOTES, RULE)[0]?.address).toBe(SOL);
    const neither = pool("p2", token(BONK, "Bonk"), token(FAKE, "Fake"), "10", "1");
    expect(searchTokens([neither], "fake", QUOTES, RULE)[0]?.address).toBe(FAKE);
  });

  it("lists the quote asset itself when the text names it and not the token it is paired with", () => {
    const withUsdc = pool("p1", token(BONK, "Bonk"), token(USDC, "USDC"), "9000", "0.00003");
    const withSol = pool("p2", token(FAKE, "Fake"), token(SOL, "SOL"), "100", "1");
    expect(searchTokens([withUsdc], "usdc", QUOTES, RULE).map((found) => found.address)).toEqual([USDC]);
    expect(searchTokens([withSol], "sol", QUOTES, RULE).map((found) => found.address)).toEqual([SOL]);
    // The text names the paired token, or both sides: the token is the answer.
    expect(searchTokens([withUsdc], "bonk", QUOTES, RULE).map((found) => found.address)).toEqual([BONK]);
    expect(
      searchTokens([pool("p3", token(BONK, "Bonk"), token(USDC, "Bonk USDC"), "1", "1")], "bonk", QUOTES, RULE)[0]
        ?.address,
    ).toBe(BONK);
  });

  it("puts a listed token before a look-alike with a bigger reserve", () => {
    const pools = [
      pool("p1", token(FAKE, "Bonk", false), token(SOL, "SOL"), "99999999", "7"),
      pool("p2", token(BONK, "Bonk"), token(SOL, "SOL"), "1000", "0.00002"),
    ];
    expect(searchTokens(pools, "bonk", QUOTES, RULE).map((found) => [found.address, found.listed])).toEqual([
      [BONK, true],
      [FAKE, false],
    ]);
  });
});
