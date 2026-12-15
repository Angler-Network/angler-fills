import { describe, expect, it } from "vitest";
import { sampleAddress } from "@/tests/support/solana-samples";
import type { PoolView } from "../api";
import { isThinPool, poolHasToken, poolsHolding, selectPool, tokenPriceUsd, tokenSide } from "./pools";

const MAX_RATIO = "100";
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

const RULE = { maxLiquidityToVolume: MAX_RATIO, activeTradeShare: "0.25" };

describe("selectPool", () => {
  const list = [asBase, asQuote];

  it("prefers the picked pool, even one the list does not hold", () => {
    const outside = pool("Z", SCREEN, OTHER);
    expect(selectPool(list, SCREEN, RULE, outside, "B")).toEqual({ pool: outside, notice: undefined });
  });

  it("uses the pool of the link, else the main pool", () => {
    expect(selectPool(list, SCREEN, RULE, undefined, "B").pool).toBe(asQuote);
    expect(selectPool(list, SCREEN, RULE).pool).toBe(asBase);
  });

  it("says when the pool of the link is not in the list", () => {
    const selection = selectPool(list, SCREEN, RULE, undefined, "missing");
    expect(selection.pool).toBe(asBase);
    expect(selection.notice).toMatch(/not among the pools/);
  });

  it("has no pool and no notice while the list is empty", () => {
    expect(selectPool([], SCREEN, RULE, undefined, "missing")).toEqual({ pool: undefined, notice: undefined });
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

describe("poolsHolding", () => {
  const side = (address: string) => ({ address });
  const entry = (address: string, base: string, quote: string) => ({
    address,
    baseToken: side(base),
    quoteToken: side(quote),
  });

  it.each([
    [
      "USDC's real pool from SOL's list, each pool once",
      [
        [entry("fake", "FAKESOL", "USDC")],
        [entry("orca", "SOL", "USDC"), entry("jup", "JUP", "SOL")],
        [entry("orca", "SOL", "USDC")],
      ],
      ["fake", "orca"],
    ],
    ["no pool of the token", [[entry("jup", "JUP", "SOL")]], []],
  ])("takes %s", (_name, lists, expected) => {
    expect(poolsHolding(lists, "USDC").map((pool) => pool.address)).toEqual(expected);
  });
});
