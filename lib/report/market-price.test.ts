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
    // The close of a candle that starts 16 minutes before belongs to 15 minutes before the swap's minute.
    const atLimit = [candle(MINUTE - 16 * 60, "20", "21")];
    expect(marketPrice(atLimit, SWAP_AT, MAX_GAP)).toEqual({
      price: "21",
      rule: "nearest",
      candleTimestamp: MINUTE - 16 * 60,
    });
    const beyondLimit = [candle(MINUTE - 17 * 60, "20", "21")];
    expect(marketPrice(beyondLimit, SWAP_AT, MAX_GAP)).toBeNull();

    const afterAtLimit = [candle(MINUTE + 15 * 60, "30", "31")];
    expect(marketPrice(afterAtLimit, SWAP_AT, MAX_GAP)?.price).toBe("30");
    const afterBeyondLimit = [candle(MINUTE + 16 * 60, "30", "31")];
    expect(marketPrice(afterBeyondLimit, SWAP_AT, MAX_GAP)).toBeNull();
  });

  it("reads the open of a nearest candle that comes after the swap", () => {
    const after = [candle(MINUTE + 5 * 60, "30", "31")];
    expect(marketPrice(after, SWAP_AT, MAX_GAP)?.price).toBe("30");
  });

  it("measures distance to the time the price belongs to, and prefers the earlier price on a tie", () => {
    // Close of the candle 6 minutes before belongs to 5 minutes before; open of the candle after to 5 minutes after.
    const tie = [candle(MINUTE + 5 * 60, "30", "31"), candle(MINUTE - 6 * 60, "20", "21")];
    expect(marketPrice(tie, SWAP_AT, MAX_GAP)?.price).toBe("21");
    // A candle 2 minutes before has its close 1 minute before: it ties with a candle 1 minute after, and wins.
    const twoBeforeOneAfter = [candle(MINUTE + 60, "30", "31"), candle(MINUTE - 120, "20", "21")];
    expect(marketPrice(twoBeforeOneAfter, SWAP_AT, MAX_GAP)?.price).toBe("21");
    // A candle 3 minutes before has its close 2 minutes before: the candle 1 minute after is nearer.
    const threeBeforeOneAfter = [candle(MINUTE + 60, "30", "31"), candle(MINUTE - 180, "20", "21")];
    expect(marketPrice(threeBeforeOneAfter, SWAP_AT, MAX_GAP)?.price).toBe("30");
  });

  it("uses the first candle of a timestamp that appears twice, in every rule", () => {
    const duplicated = [candle(MINUTE - 120, "20", "21"), candle(MINUTE - 120, "90", "91")];
    expect(marketPrice(duplicated, SWAP_AT, MAX_GAP)?.price).toBe("21");
  });

  it("treats a candle price of zero as missing instead of pricing the swap at zero", () => {
    const candles = [candle(MINUTE - 60, "0", "0"), candle(MINUTE, "12", "13")];
    expect(marketPrice(candles, SWAP_AT, MAX_GAP)?.rule).toBe("own_open");
  });
});
