import { describe, expect, it } from "vitest";
import { candle } from "@/lib/report/test-helpers";
import { firstCandleOpeningAtOrAfter, usableCandles } from "./entry-exit";
import { MINUTE, minuteCandles } from "./test-helpers";

const sorted = usableCandles(minuteCandles(10, { 0: "1", 1: "2", 2: "3" }));

describe("firstCandleOpeningAtOrAfter", () => {
  it("takes the candle that opens exactly at the time", () => {
    expect(firstCandleOpeningAtOrAfter(sorted, MINUTE + 60, 5)).toEqual({ candleTime: MINUTE + 60, price: "2" });
  });

  it("takes the next candle one second after the open", () => {
    expect(firstCandleOpeningAtOrAfter(sorted, MINUTE + 61, 5)).toEqual({ candleTime: MINUTE + 120, price: "3" });
  });

  it("never takes a candle that opened before the time, even the closest one", () => {
    expect(firstCandleOpeningAtOrAfter(sorted, MINUTE + 119, 5)?.candleTime).toBe(MINUTE + 120);
  });

  it("reaches over missing candles up to the gap, the gap included", () => {
    const sparse = usableCandles([candle(MINUTE, "1", "1"), candle(MINUTE + 5 * 60, "4", "4")]);
    expect(firstCandleOpeningAtOrAfter(sparse, MINUTE + 1, 5)).toEqual({ candleTime: MINUTE + 300, price: "4" });
    expect(firstCandleOpeningAtOrAfter(sparse, MINUTE + 1, 4)).toBeNull();
  });

  it("finds nothing after the last candle or in an empty series", () => {
    expect(firstCandleOpeningAtOrAfter(sorted, MINUTE + 10 * 60, 5)).toBeNull();
    expect(firstCandleOpeningAtOrAfter([], MINUTE, 5)).toBeNull();
  });
});

describe("usableCandles", () => {
  it("drops candles without a price above zero, keeps the first of a duplicated minute and sorts", () => {
    const result = usableCandles([
      candle(MINUTE + 120, "3", "3"),
      candle(MINUTE, "0", "0"),
      candle(MINUTE + 60, "2", "2"),
      candle(MINUTE + 60, "9", "9"),
    ]);
    expect(result.map((item) => [item.timestamp, item.open])).toEqual([
      [MINUTE + 60, "2"],
      [MINUTE + 120, "3"],
    ]);
  });
});
