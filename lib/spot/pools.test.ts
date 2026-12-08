import { describe, expect, it } from "vitest";
import { sampleAddress } from "@/lib/test/solana-samples";
import type { PoolView } from "./api";
import { defaultPool, isThinPool, poolHasToken, selectPool, tokenPriceUsd, tokenSide } from "./pools";

const SCREEN = sampleAddress(1);
const OTHER = sampleAddress(2);

const LISTED = sampleAddress(7);

/** Only the token `LISTED` is linked to a listed coin, like USDC next to a look-alike token. */
function pool(address: string, base: string, quote: string): PoolView {
  const token = (mint: string) => ({
    address: mint,
    symbol: "T",
    name: "T",
    ...(mint === LISTED ? { coingeckoCoinId: "listed" } : {}),
  });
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
    expect(selectPool(list, SCREEN, outside, "B")).toEqual({ pool: outside, notice: undefined });
  });

  it("uses the pool of the link, else the default pool", () => {
    expect(selectPool(list, SCREEN, undefined, "B").pool).toBe(asQuote);
    expect(selectPool(list, SCREEN).pool).toBe(asBase);
  });

  it("says when the pool of the link is not in the list", () => {
    const selection = selectPool(list, SCREEN, undefined, "missing");
    expect(selection.pool).toBe(asBase);
    expect(selection.notice).toMatch(/not among the pools/);
  });

  it("has no pool and no notice while the list is empty", () => {
    expect(selectPool([], SCREEN, undefined, "missing")).toEqual({ pool: undefined, notice: undefined });
  });
});

describe("defaultPool", () => {
  const lookAlike = pool("LOOK", SCREEN, OTHER);
  const listed = pool("LISTED", LISTED, SCREEN);

  it("skips a pool whose other token is linked to no listed coin, even when Coingecko lists it first", () => {
    expect(defaultPool([lookAlike, listed], SCREEN)).toEqual({ pool: listed, notice: undefined });
  });

  it("finds the other token on either side of the pool", () => {
    expect(defaultPool([lookAlike, pool("L2", SCREEN, LISTED)], SCREEN).pool?.address).toBe("L2");
  });

  it("uses the first pool and says so when no pool qualifies", () => {
    const fallback = defaultPool([lookAlike, pool("B", OTHER, SCREEN)], SCREEN);
    expect(fallback.pool).toBe(lookAlike);
    expect(fallback.notice).toMatch(/first pool is shown/);
  });

  it("has no pool and no notice for an empty list", () => {
    expect(defaultPool([], SCREEN)).toEqual({ pool: undefined, notice: undefined });
  });
});

describe("isThinPool", () => {
  it.each([
    ["999.99", true],
    ["0", true],
    ["1000", false],
    ["1363412.5", false],
    [null, false],
  ])("a pool with %s of liquidity against a limit of 1000 is thin: %s", (reserveInUsd, thin) => {
    expect(isThinPool({ reserveInUsd }, "1000")).toBe(thin);
  });
});
