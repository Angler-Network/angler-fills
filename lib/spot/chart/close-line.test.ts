import { describe, expect, it } from "vitest";
import type { ChartCandle } from "./chart-data";
import { closeLine } from "./close-line";

const candle = (time: number, close: number): ChartCandle => ({
  time,
  open: close,
  high: close,
  low: close,
  close,
  volume: 1,
});

describe("closeLine", () => {
  it.each([
    [
      "the lowest close at the bottom, the highest at the top, oldest on the left",
      [candle(100, 2), candle(200, 4), candle(300, 3)],
      { points: "0,100 50,0 100,50", low: 2, high: 4, fromTime: 100, toTime: 300 },
    ],
    [
      "closes that never move: a flat line across the middle",
      [candle(100, 0.5), candle(200, 0.5)],
      { points: "0,50 100,50", low: 0.5, high: 0.5, fromTime: 100, toTime: 200 },
    ],
    [
      "one candle: a flat line across the box",
      [candle(100, 7)],
      { points: "0,50 100,50", low: 7, high: 7, fromTime: 100, toTime: 100 },
    ],
    ["no candle: nothing to draw", [], null],
  ])("draws %s", (_name, candles, expected) => {
    expect(closeLine(candles, 100, 100)).toEqual(expected);
  });
});
