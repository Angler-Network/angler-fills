import { describe, expect, it } from "vitest";
import type { Candle } from "@/lib/coingecko/endpoints/ohlcv";
import { pricePrecision, toChartCandles } from "./chart-data";

function candle(time: number, close: string): Candle {
  return { time, open: "1", high: "2", low: "0.5", close, volume: "10" };
}

describe("toChartCandles", () => {
  it("sorts ascending and keeps the first candle of a repeated time", () => {
    const result = toChartCandles([candle(120, "3"), candle(60, "1"), candle(60, "9"), candle(180, "4")]);
    expect(result.map((c) => [c.time, c.close])).toEqual([
      [60, 1],
      [120, 3],
      [180, 4],
    ]);
  });

  it("drops a candle with a value the chart cannot draw", () => {
    expect(toChartCandles([candle(60, "NaN"), candle(120, "2")]).map((c) => c.time)).toEqual([120]);
  });
});

describe("pricePrecision", () => {
  const at = (low: number) => [{ time: 1, open: low, high: low, low, close: low, volume: 0 }];

  it("shows 4 significant digits of the lowest price", () => {
    expect(pricePrecision(at(0.25))).toBe(4);
    expect(pricePrecision(at(0.0001))).toBe(7);
    expect(pricePrecision(at(0.0000123))).toBe(8);
  });

  it("follows a long-tail price far below 1e-12", () => {
    expect(pricePrecision(at(1e-20))).toBe(23);
    expect(pricePrecision(at(4.2e-30))).toBe(33);
  });

  it("keeps cents for large prices, and stays within what toFixed accepts", () => {
    expect(pricePrecision(at(3500))).toBe(2);
    expect(pricePrecision(at(1e-200))).toBe(100);
    expect(pricePrecision([])).toBe(2);
  });
});
