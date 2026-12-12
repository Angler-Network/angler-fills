import { describe, expect, it } from "vitest";
import { Money } from "@/lib/money";
import { candle } from "@/lib/report/test-helpers";
import { runBacktest } from "./backtest";
import {
  at,
  closeTo,
  COST_TOTAL_BPS,
  COST_TOTAL_USD,
  input,
  minuteCandles,
  news,
  only,
  realisedUsd,
  RULE,
} from "./test-helpers";
import type { PricedTrade } from "./types";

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

  it("shows exact gross, estimated and realised cost, and net figures of the trade", () => {
    const trade = only(runBacktest(input({ candles, news: [news("a", at(1))] })).trades, "taken");
    expect(trade).toMatchObject({ newsId: "a", ingestedAt: at(1), grossReturn: "0.01", grossUsd: "10" });
    expect(trade.estimate).toMatchObject({
      totalUsd: COST_TOTAL_USD,
      estimatedCostBps: COST_TOTAL_BPS,
      liquidityAsOf: "today",
    });
    expect(trade.realisedCost.exit.sizeUsd).toBe("1010");
    expect(closeTo(trade.realisedCost.totalUsd, realisedUsd("1010"))).toBe(true);
    expect(closeTo(trade.netUsd, new Money(10).minus(realisedUsd("1010")).toFixed())).toBe(true);
    expect(closeTo(trade.netReturn, new Money(trade.netUsd).div(1000).toFixed())).toBe(true);
  });
});

describe("runBacktest prices a trade at a price that traded after the news", () => {
  // A sparse pool: Coingecko opens the candle of minute 7 at the close of minute 0, a price from before the news at minute 3.
  const sparse = [
    candle(at(0), "1", "1"),
    candle(at(7), "1", "3"),
    candle(at(20), "3", "4"),
    candle(at(21), "4", "6"),
    candle(at(31), "6", "8"),
  ];

  it("enters at the close of the first candle after the news and exits at the close of the first candle after the hold", () => {
    const trade = only(
      runBacktest(input({ candles: sparse, news: [news("a", at(3))], maxGapMinutes: 15 })).trades,
      "taken",
    );
    expect(trade.entry).toEqual({ candleTime: at(7), price: "3" });
    expect(trade.exit).toEqual({ candleTime: at(20), price: "4" });
    expect(trade.grossReturn).toBe(new Money(4).div(3).minus(1).toFixed());
  });

  it("does not take the close of a candle that opened before the news, even when it closes after it", () => {
    const result = runBacktest(input({ candles: sparse, news: [news("a", at(7, 1))], maxGapMinutes: 15 }));
    expect(only(result.trades, "taken").entry).toEqual({ candleTime: at(20), price: "4" });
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
    expect(blocked.estimate.estimatedCostBps).toBe(COST_TOTAL_BPS);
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
    expect(result.trades.map((trade) => trade.status)).toEqual(["taken", "taken", "taken"]);
    const [a, b, c] = result.trades as PricedTrade[];
    // a: 1 to 1.01, gross +10. b: 1.01 to 0.909, gross -100, exit sells 900. c: 1 to 1, gross 0, exit sells 1000.
    expect([a?.grossUsd, b?.grossUsd, c?.grossUsd]).toEqual(["10", "-100", "0"]);
    expect(b?.realisedCost.exit.sizeUsd).toBe("900");
    expect(c?.realisedCost.totalUsd).toBe(COST_TOTAL_USD);
    expect(c?.netUsd).toBe("-2.002");
    const cost = [realisedUsd("1010"), realisedUsd("900"), COST_TOTAL_USD].reduce(
      (sum, usd) => sum.plus(usd),
      new Money(0),
    );
    expect(result.totals).toMatchObject({
      newsItems: 3,
      duplicateNews: 0,
      belowImportance: 0,
      taken: 3,
      blockedByCost: 0,
      noPrice: 0,
      skippedLate: 0,
      skippedOverlap: 0,
      grossPnlUsd: "-90",
    });
    expect(closeTo(result.totals.costUsd, cost.toFixed())).toBe(true);
    expect(closeTo(result.totals.netPnlUsd, new Money(-90).minus(cost).toFixed())).toBe(true);
    expect(closeTo(result.totals.hitRate ?? "", "0.3333333333333333333333333333333333333333333")).toBe(true);
  });

  it("gives a hit rate of 0.5 for one winner and one loser", () => {
    const candles = minuteCandles(60, { 1: "1", 11: "1.1", 21: "1" });
    const result = runBacktest(input({ candles, news: [news("a", at(1)), news("b", at(11))] }));
    expect(result.totals).toMatchObject({ taken: 2, hitRate: "0.5" });
  });

  it("counts a trade that breaks even before cost as a loss", () => {
    const result = runBacktest(input({ news: [news("a", at(1))] }));
    expect(result.totals).toMatchObject({ taken: 1, hitRate: "0", netPnlUsd: "-2.002" });
  });

  it("leaves the network fee out of the totals without a SOL price", () => {
    const candles = minuteCandles(60, { 1: "1", 11: "1.01" });
    const result = runBacktest(
      input({ candles, news: [news("a", at(1))], cost: { networkFeeLamports: 5000, solPriceUsd: null } }),
    );
    const trade = only(result.trades, "taken");
    expect(trade.estimate.networkFee).toEqual({ lamports: 5000, usdPerLeg: null, solPriceUsd: null });
    expect(trade.estimate.totalUsd).toBe("2");
    expect(closeTo(result.totals.costUsd, new Money(realisedUsd("1010")).minus("0.002").toFixed())).toBe(true);
  });

  it("returns empty totals with a null hit rate for no news", () => {
    expect(runBacktest(input()).totals).toMatchObject({ taken: 0, netPnlUsd: "0", costUsd: "0", hitRate: null });
  });
});

describe("runBacktest exit size", () => {
  it("gates on the estimate at entry and reports the realised cost of the exit that sells more", () => {
    const candles = minuteCandles(60, { 1: "1", 11: "10" });
    const trade = only(runBacktest(input({ candles, news: [news("a", at(1))] })).trades, "taken");
    expect(trade.estimate.estimatedCostBps).toBe(COST_TOTAL_BPS);
    expect(trade.realisedCost.exit.sizeUsd).toBe("10000");
    expect(new Money(trade.realisedCost.totalBps).gt(RULE.maxCostBps)).toBe(true);
    expect(closeTo(trade.netUsd, new Money(trade.grossUsd).minus(trade.realisedCost.totalUsd).toFixed())).toBe(true);
  });

  it("sells less when the price fell", () => {
    const candles = minuteCandles(60, { 1: "1", 11: "0.5" });
    const trade = only(runBacktest(input({ candles, news: [news("a", at(1))] })).trades, "taken");
    expect(trade.realisedCost.exit.sizeUsd).toBe("500");
  });
});

describe("runBacktest on a sell rule", () => {
  // Entry at minute 1 (price 1.00), exit 10 minutes later (price 1.01 or 0.99).
  const rising = minuteCandles(60, { 1: "1", 11: "1.01" });
  const falling = minuteCandles(60, { 1: "1", 11: "0.99" });
  const sell = { ...RULE, side: "sell" as const };

  it("earns what the price falls and loses what it rises, on the same size", () => {
    const won = only(runBacktest(input({ rule: sell, candles: falling, news: [news("a", at(1))] })).trades, "taken");
    expect(won).toMatchObject({ grossReturn: "0.01", grossUsd: "10" });
    const lost = only(runBacktest(input({ rule: sell, candles: rising, news: [news("a", at(1))] })).trades, "taken");
    expect(lost).toMatchObject({ grossReturn: "-0.01", grossUsd: "-10" });
  });

  it("buys back what it sold: the exit swaps the size times the price move, as a buy does, whatever the side", () => {
    const bought = only(runBacktest(input({ candles: rising, news: [news("a", at(1))] })).trades, "taken");
    const sold = only(runBacktest(input({ rule: sell, candles: rising, news: [news("a", at(1))] })).trades, "taken");
    expect(sold.realisedCost.exit.sizeUsd).toBe("1010");
    expect(sold.realisedCost.totalUsd).toBe(bought.realisedCost.totalUsd);
    expect(closeTo(sold.netUsd, new Money(-10).minus(realisedUsd("1010")).toFixed())).toBe(true);
  });
});

describe("runBacktest edge check", () => {
  // Ten headlines a minute apart, each followed by a price move of `move` over the 10 minute hold; the round trip costs 20.02 bps.
  const headlines = Array.from({ length: 10 }, (_, index) => news(`n${index}`, at(index * 15 + 1)));
  const rise = (move: number) =>
    minuteCandles(
      200,
      Object.fromEntries(
        headlines.flatMap((_, index) => [
          [index * 15 + 1, "1"],
          [index * 15 + 11, String(1 + move)],
        ]),
      ),
    );
  const run = (move: number, count = 10, side: "buy" | "sell" = "buy") =>
    runBacktest(input({ candles: rise(move), news: headlines.slice(0, count), rule: { ...RULE, side } }));

  it.each([
    ["a median move below the cost blocks every priced trade", 0.001, 10, "buy", "no_edge", "blocked_no_edge"],
    ["a median move above the cost trades", 0.01, 10, "buy", "edge", "taken"],
    ["a price that falls blocks a buy and trades a sell", -0.01, 10, "buy", "no_edge", "blocked_no_edge"],
    ["a price that falls trades a sell", -0.01, 10, "sell", "edge", "taken"],
    ["fewer headlines than the minimum leave the check out", 0.001, 9, "buy", "not_checked", "taken"],
  ] as const)("%s", (_name, move, count, side, verdict, status) => {
    const result = run(move, count, side);
    expect(result.edge.verdict).toBe(verdict);
    expect(new Set(result.trades.map((trade) => trade.status))).toEqual(new Set([status]));
  });

  it("reads the median in bps with its sample and holds it against the round-trip estimate", () => {
    expect(run(0.001).edge).toMatchObject({ n: 10, minSample: 10, medianMoveBps: "10", holdingMinutes: 10 });
    expect(closeTo(run(0.001).edge.costBps, COST_TOTAL_BPS)).toBe(true);
    expect(run(0.001).totals).toMatchObject({ taken: 0, blockedNoEdge: 10, netPnlUsd: "0" });
  });
});
