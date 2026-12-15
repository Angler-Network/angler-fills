import { describe, expect, it } from "vitest";
import type { TradeResult } from "@/lib/headline/types";
import { shortUtcTime, sortTrades, tableRows, tradeLineView } from "./trade-line";

const priced = (newsId: string, ingestedAt: number, netReturn: string) =>
  ({
    status: "taken",
    newsId,
    ingestedAt,
    importanceScore: 40,
    entry: { candleTime: ingestedAt, price: "0.21488" },
    exit: { candleTime: ingestedAt + 3600, price: "0.21533" },
    grossReturn: "0.0020942",
    realisedCost: { totalBps: "97.14" },
    netReturn,
  }) as unknown as TradeResult;

const unpriced = (newsId: string, ingestedAt: number) =>
  ({ status: "no_price", newsId, ingestedAt, importanceScore: 40, missing: "entry", entry: null }) as TradeResult;

describe("tradeLineView", () => {
  it("puts the prices, the gross and the cost of a priced trade on one line", () => {
    expect(tradeLineView(priced("a", 1782475320, "-0.0095"))).toEqual({
      readText: "26 Jun 12:02",
      moveText: "$0.21488 to $0.21533",
      grossText: "+0.21%",
      costText: "97.1 bps",
    });
  });

  it("leaves the figures out of a trade with no price", () => {
    expect(tradeLineView(unpriced("b", 1782475320))).toMatchObject({ moveText: null, grossText: null, costText: null });
  });

  it("prints the minute in UTC, whatever the clock of the reader", () => {
    expect(shortUtcTime(Date.UTC(2026, 0, 5, 23, 59, 59) / 1000)).toBe("5 Jan 23:59");
  });
});

describe("sortTrades", () => {
  const trades = [priced("a", 1, "-0.01"), unpriced("b", 2), priced("c", 3, "0.02"), priced("d", 4, "-0.03")];

  it.each([
    ["time", ["a", "b", "c", "d"]],
    ["net", ["c", "a", "d", "b"]],
  ] as const)("by %s", (order, ids) => {
    expect(sortTrades(trades, order).map((trade) => trade.newsId)).toEqual(ids);
  });
});

describe("tableRows", () => {
  const trades = [priced("a", 1, "-0.01"), unpriced("b", 2), priced("c", 3, "0.02"), priced("d", 4, "-0.03")];

  it.each([
    { order: "time", maxRows: 2, showAll: false, ids: ["a", "b"], hidden: 2 },
    { order: "net", maxRows: 2, showAll: false, ids: ["c", "a"], hidden: 2 },
    { order: "net", maxRows: 2, showAll: true, ids: ["c", "a", "d", "b"], hidden: 0 },
    { order: "time", maxRows: 10, showAll: false, ids: ["a", "b", "c", "d"], hidden: 0 },
  ] as const)(
    "sorts every trade before it cuts: $order, at most $maxRows, show all $showAll",
    ({ order, maxRows, showAll, ids, hidden }) => {
      const table = tableRows(trades, order, maxRows, showAll);
      expect({ ids: table.rows.map((trade) => trade.newsId), hidden: table.hidden }).toEqual({ ids, hidden });
    },
  );
});
