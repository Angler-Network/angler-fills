import { describe, expect, it } from "vitest";
import type { ChartCandle } from "./chart-data";
import { chartSummary, type ChartFacts, summaryFacts } from "./chart-summary";

const HOUR = 3_600_000;
const T = Date.UTC(2026, 11, 13, 13, 0);

const facts: ChartFacts = {
  decimals: 4,
  last: { time: T, close: 0.2021, change: 0.26 },
  view: {
    fromTime: T - 99 * HOUR,
    toTime: T,
    bars: 100,
    open: 0.1967,
    close: 0.2021,
    change: -2.75,
    high: 0.2109,
    highTime: T - 7 * HOUR,
    low: 0.1861,
    lowTime: T - 46 * HOUR,
  },
};

describe("chartSummary", () => {
  it.each([
    [
      "dates as the page writes them and a true minus",
      facts,
      "1h candles. Last: 0.2021 (+0.26%) at 13 Dec 2026, 13:00 UTC. On screen: 9 Dec 2026, 10:00 UTC to 13 Dec 2026, 13:00 UTC (100 bars), 0.1967 to 0.2021 (−2.75%), high 0.2109 at 13 Dec 2026, 06:00 UTC, low 0.1861 at 11 Dec 2026, 15:00 UTC.",
    ],
    [
      "no view: the last bar only",
      { ...facts, view: null },
      "1h candles. Last: 0.2021 (+0.26%) at 13 Dec 2026, 13:00 UTC.",
    ],
    ["no bar", { ...facts, last: null }, "1h candles: no data."],
    ["no description", null, "1h candles: no data."],
  ])("says %s", (_name, input, expected) => {
    expect(chartSummary(input, "1h candles")).toBe(expected);
  });
});

const candle = (hoursBefore: number, open: number, high: number, low: number, close: number): ChartCandle => ({
  time: (T - hoursBefore * HOUR) / 1000,
  open,
  high,
  low,
  close,
  volume: 1,
});

const CANDLES = [candle(2, 0.2, 0.21, 0.19, 0.2), candle(1, 0.2, 0.25, 0.18, 0.24), candle(0, 0.24, 0.24, 0.2, 0.21)];

describe("the summary of a chart that has not described its candles", () => {
  it.each([
    [
      "the candles' own facts when the chart cannot draw them (no description)",
      null,
      CANDLES,
      "1h candles. Last: 0.2100 (−12.50%) at 13 Dec 2026, 13:00 UTC. On screen: 13 Dec 2026, 11:00 UTC to 13 Dec 2026, 13:00 UTC (3 bars), 0.2000 to 0.2100 (+5.00%), high 0.2500 at 13 Dec 2026, 12:00 UTC, low 0.1800 at 13 Dec 2026, 12:00 UTC.",
    ],
    [
      "the candles' own facts when the chart describes no bar yet",
      { ...facts, last: null, view: null },
      CANDLES.slice(-2),
      "1h candles. Last: 0.2100 (−12.50%) at 13 Dec 2026, 13:00 UTC. On screen: 13 Dec 2026, 12:00 UTC to 13 Dec 2026, 13:00 UTC (2 bars), 0.2000 to 0.2100 (+5.00%), high 0.2500 at 13 Dec 2026, 12:00 UTC, low 0.1800 at 13 Dec 2026, 12:00 UTC.",
    ],
    ["the chart's own description when it has a bar", facts, CANDLES, chartSummary(facts, "1h candles")],
    ["no data only without a candle", { ...facts, last: null }, [], "1h candles: no data."],
  ])("says %s", (_name, described, candles, expected) => {
    expect(chartSummary(summaryFacts(described, candles, 4), "1h candles")).toBe(expected);
  });
});
