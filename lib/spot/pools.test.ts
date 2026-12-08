import { describe, expect, it } from "vitest";
import { sampleAddress } from "@/lib/test/solana-samples";
import type { PoolView } from "./api";
import { poolHasToken, selectPool, tokenPriceUsd, tokenSide } from "./pools";

const SCREEN = sampleAddress(1);
const OTHER = sampleAddress(2);

function pool(address: string, base: string, quote: string): PoolView {
  const token = (mint: string) => ({ address: mint, symbol: "T", name: "T" });
  return {
    address,
    name: "pool",
    baseToken: token(base),
    quoteToken: token(quote),
    baseTokenPriceUsd: "0.5",
    quoteTokenPriceUsd: "2",
    reserveInUsd: null,
    volumeH24Usd: null,
    createdAt: null,
  };
}

const asBase = pool("A", SCREEN, OTHER);
const asQuote = pool("B", OTHER, SCREEN);

describe("tokenSide and tokenPriceUsd", () => {
  it("charts and prices the screen token on its own side of the pool", () => {
    expect(tokenSide(asBase, SCREEN)).toBe("base");
    expect(tokenSide(asQuote, SCREEN)).toBe("quote");
    expect(tokenPriceUsd(asBase, SCREEN)).toBe("0.5");
    expect(tokenPriceUsd(asQuote, SCREEN)).toBe("2");
  });

  it("falls back to the base side for a pool of another token, and for a pool of the token against itself", () => {
    expect(tokenSide(pool("C", OTHER, sampleAddress(3)), SCREEN)).toBe("base");
    expect(tokenSide(pool("D", SCREEN, SCREEN), SCREEN)).toBe("base");
  });
});

describe("poolHasToken", () => {
  it("is true for either side", () => {
    expect(poolHasToken(asBase, SCREEN)).toBe(true);
    expect(poolHasToken(asQuote, SCREEN)).toBe(true);
    expect(poolHasToken(pool("C", OTHER, sampleAddress(3)), SCREEN)).toBe(false);
  });
});

describe("selectPool", () => {
  const list = [asBase, asQuote];

  it("prefers the picked pool, even one the list does not hold", () => {
    const outside = pool("Z", SCREEN, OTHER);
    expect(selectPool(list, outside, "B")).toEqual({ pool: outside, notice: undefined });
  });

  it("uses the pool of the link, else the first", () => {
    expect(selectPool(list, undefined, "B").pool).toBe(asQuote);
    expect(selectPool(list).pool).toBe(asBase);
  });

  it("says when the pool of the link is not in the list", () => {
    const selection = selectPool(list, undefined, "missing");
    expect(selection.pool).toBe(asBase);
    expect(selection.notice).toMatch(/not among the pools/);
  });

  it("has no pool and no notice while the list is empty", () => {
    expect(selectPool([], undefined, "missing")).toEqual({ pool: undefined, notice: undefined });
  });
});
