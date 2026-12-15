import { describe, expect, it } from "vitest";
import type { BacktestResponse } from "@/lib/headline/schema/api";
import { emptyNotices } from "./empty-state";

/** The parts of a response `emptyNotices` reads, the rest left out. */
function response(parts: {
  news?: Partial<BacktestResponse["news"]>;
  candles?: number;
  newsItems?: number;
  trades?: unknown[];
  blockedByCost?: number;
  blockedNoEdge?: number;
  minImportance?: number;
  keyword?: string;
  highestImportance?: number | null;
  suggestion?: BacktestResponse["suggestion"];
  stock?: BacktestResponse["token"]["stock"];
}): BacktestResponse {
  const trades = parts.trades ?? [];
  return {
    token: { symbol: "JUP", coinName: "Jupiter", stock: parts.stock ?? null },
    news: {
      unavailable: null,
      fetched: 16,
      named: 16,
      minCoinConfidence: 0.91,
      matched: 16,
      beforeCandles: 0,
      highestImportance: parts.highestImportance ?? null,
      ...parts.news,
    },
    candles: { count: parts.candles ?? 100 },
    suggestion: parts.suggestion ?? null,
    result: {
      rule: { minImportance: parts.minImportance ?? 60, keyword: parts.keyword ?? "" },
      trades,
      totals: {
        newsItems: parts.newsItems ?? 16,
        taken: 0,
        blockedByCost: parts.blockedByCost ?? 0,
        blockedNoEdge: parts.blockedNoEdge ?? 0,
      },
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
        "None of the 16 items inside the candle span reaches importance 60. The highest is 38. A minimum of 38 gives 2 trades.",
      ],
    },
    {
      name: "says the highest importance alone when no minimum gives a trade",
      given: response({ highestImportance: 38 }),
      expected: ["None of the 16 items inside the candle span reaches importance 60. The highest is 38."],
    },
    {
      name: "says there is no news at the importance asked for, and the highest Angler has",
      given: response({
        news: { fetched: 0, named: 0, matched: 0, askedMinImportance: 90 },
        newsItems: 0,
        suggestion: { minImportance: 44, trades: null },
      }),
      expected: [
        "Angler has no news about JUP at importance 90 or more in the window. The highest among its newest items is 44.",
      ],
    },
    {
      name: "says there is no news at the importance asked for, with no suggestion to make",
      given: response({ news: { fetched: 0, named: 0, matched: 0, askedMinImportance: 90 }, newsItems: 0 }),
      expected: ["Angler has no news about JUP at importance 90 or more in the window."],
    },
    {
      name: "says when the items name the coin but Angler scored it too low",
      given: response({ news: { named: 9, matched: 0 }, newsItems: 0 }),
      expected: [
        "Angler returned 16 items for the ticker JUP, and 9 name Jupiter, but Angler scored its coin below 0.91 in all of them: they are namesakes or passing mentions, so they are left out.",
      ],
    },
    {
      name: "says a tokenized stock's headlines carry no tag of its ticker, and names the company, not the coin",
      given: response({
        news: { fetched: 12, named: 0, matched: 0 },
        newsItems: 0,
        stock: { ticker: "NVDA", company: "Nvidia" },
      }),
      expected: [
        "Angler returned 12 items for the text Nvidia, and none is tagged with the equity NVDA: they mention the word, not the company, so they are left out.",
      ],
    },
    {
      name: "says a tokenized stock has no news at the importance asked for",
      given: response({
        news: { fetched: 0, named: 0, matched: 0, askedMinImportance: 90 },
        newsItems: 0,
        stock: { ticker: "NVDA", company: "Nvidia" },
      }),
      expected: ["Angler has no news about Nvidia at importance 90 or more in the window."],
    },
    {
      name: "says the keyword left out every linked headline",
      given: response({ news: { matched: 0, keywordExcluded: 3 }, newsItems: 0, keyword: "airdrop" }),
      expected: ['Angler has 3 headlines linked to JUP in the window, and none holds "airdrop" in its headline.'],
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
        "Every matching item is blocked by the cost limit: the estimated cost is 0.63% (62.5 bps) and the limit is 0.50% (50 bps).",
      ],
    },
    {
      name: "leaves the edge block to the totals, which give the numbers",
      given: response({ trades: [blocked, blocked], blockedNoEdge: 2 }),
      expected: [],
    },
  ];

  it.each(cases)("$name", ({ given, expected }) => {
    expect(emptyNotices(given)).toEqual(expected);
  });
});
