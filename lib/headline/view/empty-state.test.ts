import { describe, expect, it } from "vitest";
import type { BacktestResponse } from "@/lib/headline/api";
import { emptyNotices } from "./empty-state";

/** The parts of a response `emptyNotices` reads, the rest left out. */
function response(parts: {
  news?: Partial<BacktestResponse["news"]>;
  candles?: number;
  newsItems?: number;
  trades?: unknown[];
  blockedByCost?: number;
  minImportance?: number;
  highestImportance?: number | null;
  suggestion?: BacktestResponse["suggestion"];
}): BacktestResponse {
  const trades = parts.trades ?? [];
  return {
    token: { symbol: "JUP", coinName: "Jupiter" },
    news: {
      unavailable: null,
      fetched: 16,
      matched: 16,
      beforeCandles: 0,
      highestImportance: parts.highestImportance ?? null,
      ...parts.news,
    },
    candles: { count: parts.candles ?? 100 },
    suggestion: parts.suggestion ?? null,
    result: {
      rule: { minImportance: parts.minImportance ?? 60 },
      trades,
      totals: { newsItems: parts.newsItems ?? 16, taken: 0, blockedByCost: parts.blockedByCost ?? 0 },
    },
  } as unknown as BacktestResponse;
}

const blocked = { status: "blocked_by_cost", estimate: { estimatedCostBps: "62.5", limitBps: "50" } };

describe("emptyNotices", () => {
  const cases = [
    {
      name: "says the highest importance and the minimum that gives trades",
      given: response({ highestImportance: 38, suggestion: { minImportance: 38, trades: 2 } }),
      expected: [
        "None of the 16 news items inside the candle span reaches importance 60. The highest is 38. A minimum of 38 gives 2 trades.",
      ],
    },
    {
      name: "says the highest importance alone when no minimum gives a trade",
      given: response({ highestImportance: 38 }),
      expected: ["None of the 16 news items inside the candle span reaches importance 60. The highest is 38."],
    },
    {
      name: "says there is no news",
      given: response({ news: { fetched: 0, matched: 0 }, newsItems: 0 }),
      expected: ["Angler has no news about JUP in the window."],
    },
    {
      name: "says all news came before the candles",
      given: response({ news: { beforeCandles: 16 }, newsItems: 0 }),
      expected: ["All 16 news items were ingested before the candles start, so there is nothing to trade on."],
    },
    {
      name: "says the cost and the limit when every item is blocked",
      given: response({ trades: [blocked, blocked], blockedByCost: 2 }),
      expected: [
        "Every matching item is blocked by the cost limit: the estimated cost is 62.5 bps and the limit is 50.0 bps.",
      ],
    },
  ];

  it.each(cases)("$name", ({ given, expected }) => {
    expect(emptyNotices(given)).toEqual(expected);
  });
});
