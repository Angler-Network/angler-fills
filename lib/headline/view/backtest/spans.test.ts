import { describe, expect, it } from "vitest";
import type { BacktestResponse } from "@/lib/headline/schema/api";
import { testedLine } from "./spans";

const FIRST_CANDLE = Date.parse("2026-07-01T00:00:00Z") / 1000;

function response(parts: { newsItems: number; below: number; beforeCandles: number; read: number; planned: number }) {
  return {
    news: {
      coveredFrom: "2026-06-14T21:58:00.000Z",
      to: "2026-12-11T21:58:00.000Z",
      beforeCandles: parts.beforeCandles,
    },
    candles: { coveredFrom: FIRST_CANDLE, windows: { planned: parts.planned, read: parts.read } },
    result: { totals: { newsItems: parts.newsItems, belowImportance: parts.below } },
  } as unknown as BacktestResponse;
}

describe("testedLine", () => {
  it.each([
    [
      "counts the headlines at or above the rule, not those the recording holds below it",
      { newsItems: 35, below: 34, beforeCandles: 0, read: 31, planned: 31 },
      "Tested on 1 headline from 14 Jun 2026 to 11 Dec 2026 · CoinGecko minute OHLCV, 31 windows",
    ],
    [
      "starts at the first candle read and counts what was left out when the budget dropped windows",
      { newsItems: 80, below: 0, beforeCandles: 12, read: 100, planned: 130 },
      "Tested on 80 headlines from 1 Jul 2026 to 11 Dec 2026 · CoinGecko minute OHLCV, 100 windows · 12 older headlines not run",
    ],
  ])("%s", (_name, parts, expected) => {
    expect(testedLine(response(parts))).toBe(expected);
  });
});
