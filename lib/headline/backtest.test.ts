import { describe, expect, it } from "vitest";
import { runBacktest } from "./backtest";
import { COST_TOTAL_BPS, COST_TOTAL_USD, input, MINUTE, minuteCandles, news, RULE } from "./test-helpers";
import type { PricedTrade, TradeResult } from "./types";

const at = (minute: number, seconds = 0) => MINUTE + minute * 60 + seconds;

function only<T extends TradeResult["status"]>(trades: TradeResult[], status: T): TradeResult & { status: T } {
  const found = trades.filter((trade) => trade.status === status);
  expect(found).toHaveLength(1);
  return found[0] as TradeResult & { status: T };
}

describe("runBacktest entry and exit", () => {
  const candles = minuteCandles(60, { 1: "1", 2: "1.5", 11: "1.01", 12: "2" });

  it("enters at the candle that opens exactly at ingestedAt and exits after the holding time", () => {
    const result = runBacktest(input({ candles, news: [news("a", at(1))] }));
    const trade = only(result.trades, "taken");
    expect(trade.entry).toEqual({ candleTime: at(1), price: "1" });
    expect(trade.exit).toEqual({ candleTime: at(11), price: "1.01" });
  });

  it("enters one candle later when the news is one second after a candle open", () => {
    const result = runBacktest(input({ candles, news: [news("a", at(1, 1))] }));
    const trade = only(result.trades, "taken");
    expect(trade.entry).toEqual({ candleTime: at(2), price: "1.5" });
    expect(trade.exit).toEqual({ candleTime: at(12), price: "2" });
  });

  it("shows exact gross, cost and net figures of the trade", () => {
    const trade = only(runBacktest(input({ candles, news: [news("a", at(1))] })).trades, "taken");
    expect(trade).toMatchObject({
      newsId: "a",
      ingestedAt: at(1),
      grossReturn: "0.01",
      grossUsd: "10",
      netUsd: "7.998",
      netReturn: "0.007998",
    });
    expect(trade.cost).toMatchObject({ totalUsd: COST_TOTAL_USD, totalBps: COST_TOTAL_BPS, liquidityAsOf: "today" });
  });

  it("uses ingestedAt and not any publication time", () => {
    const result = runBacktest(input({ candles, news: [news("a", at(2, 1))] }));
    expect(only(result.trades, "taken").entry.candleTime).toBe(at(3));
  });
});

describe("runBacktest without a price", () => {
  it("lists a news item after the last candle as no price at entry", () => {
    const result = runBacktest(input({ candles: minuteCandles(10), news: [news("a", at(20))] }));
    expect(only(result.trades, "no_price")).toMatchObject({ newsId: "a", missing: "entry", entry: null });
    expect(result.totals).toMatchObject({ taken: 0, noPrice: 1 });
  });

  it("lists a news item whose exit has no candle within the gap, with its entry", () => {
    const result = runBacktest(input({ candles: minuteCandles(12), news: [news("a", at(5))] }));
    expect(only(result.trades, "no_price")).toMatchObject({
      missing: "exit",
      entry: { candleTime: at(5), price: "1" },
    });
  });

  it("accepts a candle exactly at the gap and refuses one a minute further", () => {
    const sparse = [...minuteCandles(3), ...minuteCandles(100).slice(15)];
    const inGap = runBacktest(input({ candles: sparse, news: [news("a", at(1))], maxGapMinutes: 4 }));
    expect(only(inGap.trades, "taken").exit.candleTime).toBe(at(15));
    const beyond = runBacktest(input({ candles: sparse, news: [news("a", at(1))], maxGapMinutes: 3 }));
    expect(only(beyond.trades, "no_price").missing).toBe("exit");
  });

  it("does not keep the next news item out", () => {
    const candles = [...minuteCandles(8), ...minuteCandles(60).slice(30)];
    const result = runBacktest(input({ candles, news: [news("a", at(1)), news("b", at(32))], maxGapMinutes: 2 }));
    expect(result.trades.map((trade) => [trade.newsId, trade.status])).toEqual([
      ["a", "no_price"],
      ["b", "taken"],
    ]);
  });
});

describe("runBacktest skips and limits", () => {
  it("lists a late item as skipped and never trades it", () => {
    const result = runBacktest(input({ news: [news("a", at(1), { late: true })] }));
    expect(result.trades).toEqual([{ status: "skipped_late", newsId: "a", ingestedAt: at(1), importanceScore: 80 }]);
    expect(result.totals.skippedLate).toBe(1);
  });

  it("does not open a second trade while one is open, and says which one", () => {
    const result = runBacktest(input({ news: [news("b", at(5)), news("a", at(1))] }));
    expect(result.trades.map((trade) => [trade.newsId, trade.status])).toEqual([
      ["a", "taken"],
      ["b", "skipped_overlap"],
    ]);
    expect(only(result.trades, "skipped_overlap")).toMatchObject({ openTradeNewsId: "a", openUntil: at(11) });
    expect(result.totals).toMatchObject({ taken: 1, skippedOverlap: 1 });
  });

  it("trades again from the minute the open trade closes", () => {
    const result = runBacktest(input({ news: [news("a", at(1)), news("b", at(11)), news("c", at(21, 1))] }));
    expect(result.trades.map((trade) => trade.status)).toEqual(["taken", "taken", "taken"]);
  });

  it("blocks a trade whose cost is above the limit, lists it, and counts it in no total", () => {
    const rule = { ...RULE, maxCostBps: "20.01" };
    const result = runBacktest(input({ rule, news: [news("a", at(1))] }));
    const blocked = only(result.trades, "blocked_by_cost") as PricedTrade;
    expect(blocked.cost.totalBps).toBe(COST_TOTAL_BPS);
    expect(result.totals).toMatchObject({ taken: 0, blockedByCost: 1, netPnlUsd: "0", hitRate: null });
  });

  it("lets a blocked trade stay closed: the next news item is not an overlap", () => {
    const rule = { ...RULE, maxCostBps: "1" };
    const result = runBacktest(input({ rule, news: [news("a", at(1)), news("b", at(2))] }));
    expect(result.trades.map((trade) => trade.status)).toEqual(["blocked_by_cost", "blocked_by_cost"]);
  });

  it("counts items under the minimum importance and does not list them", () => {
    const result = runBacktest(
      input({ news: [news("a", at(1), { importanceScore: 49 }), news("b", at(30), { importanceScore: 50 })] }),
    );
    expect(result.trades.map((trade) => trade.newsId)).toEqual(["b"]);
    expect(result.totals).toMatchObject({ newsItems: 2, belowImportance: 1, taken: 1 });
  });
});

describe("runBacktest totals", () => {
  it("sums taken trades in exact decimals and takes the hit rate from the net return", () => {
    const candles = minuteCandles(60, { 1: "1", 11: "1.01", 21: "0.909" });
    const result = runBacktest(input({ candles, news: [news("a", at(1)), news("b", at(11)), news("c", at(40))] }));
    // a: 1 to 1.01, gross +10, net 7.998. b: 1.01 to 0.909, gross -100, net -102.002. c: 1 to 1, gross 0, net -2.002.
    expect(result.trades.map((trade) => trade.status)).toEqual(["taken", "taken", "taken"]);
    expect(result.totals).toEqual({
      newsItems: 3,
      belowImportance: 0,
      taken: 3,
      blockedByCost: 0,
      noPrice: 0,
      skippedLate: 0,
      skippedOverlap: 0,
      grossPnlUsd: "-90",
      costUsd: "6.006",
      netPnlUsd: "-96.006",
      hitRate: "0.333333333333333333333333333333333333333333333333333333333333",
    });
  });

  it("returns empty totals with a null hit rate for no news", () => {
    expect(runBacktest(input()).totals).toMatchObject({ taken: 0, netPnlUsd: "0", costUsd: "0", hitRate: null });
  });
});
