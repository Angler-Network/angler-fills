import { describe, expect, it } from "vitest";
import { chartSummary, type ChartFacts } from "./chart-summary";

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
