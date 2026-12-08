import { describe, expect, it } from "vitest";
import type { PoolView } from "./api";
import { searchTokens } from "./search-tokens";

const SOL = "So11111111111111111111111111111111111111112";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const BONK = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
const FAKE = "FakeBonk11111111111111111111111111111111111";
const QUOTES = new Set([SOL, USDC]);

const token = (address: string, symbol: string) => ({ address, symbol, name: symbol });
function pool(
  address: string,
  base: PoolView["baseToken"],
  quote: PoolView["baseToken"],
  reserve: string,
  basePrice: string,
): PoolView {
  return {
    address,
    name: `${base.symbol} / ${quote.symbol}`,
    baseToken: base,
    quoteToken: quote,
    baseTokenPriceUsd: basePrice,
    quoteTokenPriceUsd: "1",
    reserveInUsd: reserve,
    volumeH24Usd: null,
    createdAt: null,
  };
}

describe("searchTokens", () => {
  it("makes one entry per token, priced in its most liquid pool, most liquid first", () => {
    const pools = [
      pool("p1", token(BONK, "Bonk"), token(SOL, "SOL"), "1000", "0.00002"),
      pool("p2", token(BONK, "Bonk"), token(USDC, "USDC"), "9000", "0.00003"),
      pool("p3", token(FAKE, "Bonk"), token(SOL, "SOL"), "50", "7"),
    ];
    expect(searchTokens(pools, "bonk", QUOTES)).toEqual([
      { address: BONK, symbol: "Bonk", name: "Bonk", priceUsd: "0.00003", liquidityUsd: "9000", pools: 2 },
      { address: FAKE, symbol: "Bonk", name: "Bonk", priceUsd: "7", liquidityUsd: "50", pools: 1 },
    ]);
  });

  it("takes the side that is no quote asset, whichever side it is on", () => {
    const flipped = pool("p1", token(SOL, "SOL"), token(BONK, "Bonk"), "1000", "150");
    const [found] = searchTokens([flipped], "bonk", QUOTES);
    expect(found).toMatchObject({ address: BONK, priceUsd: "1" });
  });

  it("takes the side that matches the text when both or neither side is a quote asset", () => {
    const both = pool("p1", token(USDC, "USDC"), token(SOL, "SOL"), "1000", "1");
    expect(searchTokens([both], "sol", QUOTES)[0]?.address).toBe(SOL);
    const neither = pool("p2", token(BONK, "Bonk"), token(FAKE, "Fake"), "10", "1");
    expect(searchTokens([neither], "fake", QUOTES)[0]?.address).toBe(FAKE);
  });
});
