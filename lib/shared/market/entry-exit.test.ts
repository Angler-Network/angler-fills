import { describe, expect, it } from "vitest";
import { candle } from "@/tests/support/report-helpers";
import { firstCandleOpeningAtOrAfter, firstCloseOpeningAtOrAfter, usableCandles, usableCloses } from "./entry-exit";
import { MINUTE, minuteCandles } from "@/tests/support/headline-helpers";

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

describe("usableCandles duplicates and bad opens", () => {
  const a = candle(MINUTE, "1", "1");
  const b = candle(MINUTE, "2", "2");
  const other = candle(MINUTE + 60, "3", "3");

  it("counts identical duplicates once, whatever the order or the notation", () => {
    const same = candle(MINUTE, "1.0", "1.0");
    expect(usableCandles([a, same, other])).toEqual(usableCandles([other, same, a]));
    expect(usableCandles([a, same, other]).map((item) => [item.timestamp, item.open])).toEqual([
      [MINUTE, "1"],
      [MINUTE + 60, "3"],
    ]);
  });

  it("makes a minute with conflicting duplicates missing, in any order and with a third copy", () => {
    for (const order of [
      [a, b],
      [b, a],
      [a, b, a],
      [a, a, b],
    ]) {
      expect(usableCandles([...order, other]).map((item) => item.timestamp)).toEqual([MINUTE + 60]);
    }
  });

  it("makes a candle whose open is not a decimal missing instead of throwing", () => {
    for (const open of ["abc", "", "NaN", "Infinity", "0x10", "-1", "0"]) {
      expect(usableCandles([candle(MINUTE, open, "1"), other]).map((item) => item.timestamp)).toEqual([MINUTE + 60]);
    }
  });

  it("lets a valid candle stand when its duplicate has a bad open", () => {
    expect(usableCandles([candle(MINUTE, "abc", "1"), a]).map((item) => item.open)).toEqual(["1"]);
  });
});

describe("usableCandles", () => {
  it("drops candles without a price above zero and sorts", () => {
    const result = usableCandles([
      candle(MINUTE + 120, "3", "3"),
      candle(MINUTE, "0", "0"),
      candle(MINUTE + 60, "2", "2"),
    ]);
    expect(result.map((item) => [item.timestamp, item.open])).toEqual([
      [MINUTE + 60, "2"],
      [MINUTE + 120, "3"],
    ]);
  });
});

describe("usableCloses and firstCloseOpeningAtOrAfter", () => {
  it("price a candle at its close, not at its open", () => {
    const closes = usableCloses([candle(MINUTE, "1", "5"), candle(MINUTE + 60, "5", "7")]);
    expect(firstCloseOpeningAtOrAfter(closes, MINUTE, 5)).toEqual({ candleTime: MINUTE, price: "5" });
    expect(firstCloseOpeningAtOrAfter(closes, MINUTE + 1, 5)).toEqual({ candleTime: MINUTE + 60, price: "7" });
  });

  it("makes a candle whose close is not a decimal above zero missing, and a minute with two closes missing", () => {
    for (const close of ["abc", "", "NaN", "-1", "0"]) {
      expect(
        usableCloses([candle(MINUTE, "1", close), candle(MINUTE + 60, "1", "2")]).map((item) => item.timestamp),
      ).toEqual([MINUTE + 60]);
    }
    expect(usableCloses([candle(MINUTE, "1", "2"), candle(MINUTE, "1", "3")])).toEqual([]);
  });
});
