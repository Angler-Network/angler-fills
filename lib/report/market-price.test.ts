import { describe, expect, it } from "vitest";
import { marketPrice } from "./market-price";
import { candle, MINUTE } from "@/tests/support/report-helpers";

const SWAP_AT = MINUTE + 30;
const MAX_GAP = 15;

describe("marketPrice", () => {
  it("takes the close of the previous full minute, not the swap's own minute", () => {
    const candles = [candle(MINUTE - 60, "10", "11"), candle(MINUTE, "12", "13")];
    expect(marketPrice(candles, SWAP_AT, MAX_GAP)).toEqual({
      price: "11",
      rule: "prev_close",
      candleTimestamp: MINUTE - 60,
      ageSeconds: 0,
      // The test candle's low and high are its open.
      low: "10",
      high: "10",
    });
  });

  it("uses the open of the swap's own minute when the swap's minute is the first candle", () => {
    const candles = [candle(MINUTE, "12", "13"), candle(MINUTE + 60, "13", "14")];
    expect(marketPrice(candles, SWAP_AT, MAX_GAP)).toEqual({
      price: "12",
      rule: "own_open",
      candleTimestamp: MINUTE,
      ageSeconds: null,
      low: "12",
      high: "12",
    });
  });

  it("falls back to the nearest candle, inclusive at the gap limit, and none beyond it", () => {
    // The close of a candle that starts 16 minutes before belongs to 15 minutes before the swap's minute.
    const atLimit = [candle(MINUTE - 16 * 60, "20", "21")];
    expect(marketPrice(atLimit, SWAP_AT, MAX_GAP)).toEqual({
      price: "21",
      rule: "nearest",
      candleTimestamp: MINUTE - 16 * 60,
      ageSeconds: 15 * 60,
      low: "20",
      high: "20",
    });
    const beyondLimit = [candle(MINUTE - 17 * 60, "20", "21")];
    expect(marketPrice(beyondLimit, SWAP_AT, MAX_GAP)).toBeNull();

    const afterAtLimit = [candle(MINUTE + 15 * 60, "30", "31")];
    expect(marketPrice(afterAtLimit, SWAP_AT, MAX_GAP)?.price).toBe("30");
    const afterBeyondLimit = [candle(MINUTE + 16 * 60, "30", "31")];
    expect(marketPrice(afterBeyondLimit, SWAP_AT, MAX_GAP)).toBeNull();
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

  it.each([
    { name: "the previous minute has a candle", candles: [candle(MINUTE - 60, "10", "11")], age: 0 },
    // A candle that ended 9 minutes before the swap's minute: the swap's own open carries its close across the gap.
    {
      name: "the swap's open follows a gap",
      candles: [candle(MINUTE - 10 * 60, "5", "6"), candle(MINUTE, "6", "7")],
      age: 9 * 60,
    },
    { name: "no candle is before the swap", candles: [candle(MINUTE, "6", "7")], age: null },
  ])("measures how long the pool had no trade before the swap: $name", ({ candles, age }) => {
    expect(marketPrice(candles, SWAP_AT, MAX_GAP)?.ageSeconds).toBe(age);
  });

  it("treats a candle price of zero as missing instead of pricing the swap at zero", () => {
    const candles = [candle(MINUTE - 60, "0", "0"), candle(MINUTE, "12", "13")];
    expect(marketPrice(candles, SWAP_AT, MAX_GAP)?.rule).toBe("own_open");
  });

  it("prices thousands of moments on a long candle history in well under a second", () => {
    // A stock backtest: about 30,000 minute candles and six moments for each of 1,000 trades. Building the candle map
    // on every call made this minutes of CPU, and the server stopped answering while it ran.
    const CANDLES = 30_000;
    const LOOKUPS = 6_000;
    const BUDGET_MS = 1_000;
    const candles = Array.from({ length: CANDLES }, (_, index) => candle(MINUTE + index * 60, "10", "11"));
    const started = performance.now();
    for (let index = 0; index < LOOKUPS; index += 1) {
      marketPrice(candles, MINUTE + ((index * 5) % CANDLES) * 60 + 30, MAX_GAP);
    }
    expect(performance.now() - started).toBeLessThan(BUDGET_MS);
  });
});
