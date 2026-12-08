import { describe, expect, it } from "vitest";
import { marketPrice } from "./market-price";
import { candle, MINUTE } from "./test-helpers";

const SWAP_AT = MINUTE + 30;
const MAX_GAP = 15;

describe("marketPrice", () => {
  it("takes the close of the previous full minute, not the swap's own minute", () => {
    const candles = [candle(MINUTE - 60, "10", "11"), candle(MINUTE, "12", "13")];
    expect(marketPrice(candles, SWAP_AT, MAX_GAP)).toEqual({
      price: "11",
      rule: "prev_close",
      candleTimestamp: MINUTE - 60,
    });
  });

  it("uses the open of the swap's own minute when the swap's minute is the first candle", () => {
    const candles = [candle(MINUTE, "12", "13"), candle(MINUTE + 60, "13", "14")];
    expect(marketPrice(candles, SWAP_AT, MAX_GAP)).toEqual({ price: "12", rule: "own_open", candleTimestamp: MINUTE });
  });

  it("falls back to the nearest candle, inclusive at the gap limit, and none beyond it", () => {
    const atLimit = [candle(MINUTE - 15 * 60, "20", "21")];
    expect(marketPrice(atLimit, SWAP_AT, MAX_GAP)).toEqual({
      price: "21",
      rule: "nearest",
      candleTimestamp: MINUTE - 15 * 60,
    });
    const beyondLimit = [candle(MINUTE - 16 * 60, "20", "21")];
    expect(marketPrice(beyondLimit, SWAP_AT, MAX_GAP)).toBeNull();
  });

  it("reads the open of a nearest candle that comes after the swap, and prefers the earlier one on a tie", () => {
    const after = [candle(MINUTE + 5 * 60, "30", "31")];
    expect(marketPrice(after, SWAP_AT, MAX_GAP)?.price).toBe("30");
    const tie = [candle(MINUTE + 5 * 60, "30", "31"), candle(MINUTE - 5 * 60, "20", "21")];
    expect(marketPrice(tie, SWAP_AT, MAX_GAP)?.price).toBe("21");
  });

  it("treats a candle price of zero as missing instead of pricing the swap at zero", () => {
    const candles = [candle(MINUTE - 60, "0", "0"), candle(MINUTE, "12", "13")];
    expect(marketPrice(candles, SWAP_AT, MAX_GAP)?.rule).toBe("own_open");
  });
});
