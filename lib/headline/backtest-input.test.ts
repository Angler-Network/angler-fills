import { describe, expect, it } from "vitest";
import { candle } from "@/lib/report/test-helpers";
import { runBacktest } from "./backtest";
import { HeadlineInputError } from "./errors";
import { at, input, minuteCandles, news, only, POOL, RULE } from "./test-helpers";

describe("runBacktest candles and news order", () => {
  it("prices the same from the same candles in any order", () => {
    const candles = minuteCandles(60, { 1: "1", 11: "1.01" });
    const forward = runBacktest(input({ candles, news: [news("a", at(1))] }));
    const backward = runBacktest(input({ candles: [...candles].reverse(), news: [news("a", at(1))] }));
    expect(backward).toEqual(forward);
  });

  it("counts identical duplicate candles once and treats conflicting ones as missing", () => {
    const base = minuteCandles(60, { 1: "1", 11: "1.01" });
    const same = runBacktest(input({ candles: [...base, candle(at(1), "1", "1")], news: [news("a", at(1))] }));
    expect(only(same.trades, "taken").entry.price).toBe("1");
    const conflict = [...base, candle(at(1), "2", "2")];
    for (const candles of [conflict, [...conflict].reverse()]) {
      const result = runBacktest(input({ candles, news: [news("a", at(1))] }));
      expect(only(result.trades, "taken").entry.candleTime).toBe(at(2));
    }
  });

  it("does not stop at a candle whose open is not a decimal", () => {
    const candles = [...minuteCandles(60), candle(at(1), "abc", "1")].filter(
      (item) => item.open !== "1" || item.timestamp !== at(1),
    );
    const result = runBacktest(input({ candles, news: [news("a", at(1))] }));
    expect(only(result.trades, "taken").entry.candleTime).toBe(at(2));
  });

  it("orders items of the same ingest time by a plain comparison of the id", () => {
    const result = runBacktest(input({ news: [news("a", at(1)), news("B", at(1))] }));
    expect(result.trades.map((trade) => [trade.newsId, trade.status])).toEqual([
      ["B", "taken"],
      ["a", "skipped_overlap"],
    ]);
    expect(only(result.trades, "skipped_overlap").openTradeNewsId).toBe("B");
    const reversed = runBacktest(input({ news: [news("B", at(1)), news("a", at(1))] }));
    expect(reversed.trades).toEqual(result.trades);
  });

  it("keeps the earliest of an id given twice and counts the repeat", () => {
    const items = [news("a", at(30)), news("a", at(1)), news("b", at(60))];
    const result = runBacktest(input({ news: items }));
    expect(result.trades.map((trade) => [trade.newsId, trade.ingestedAt])).toEqual([
      ["a", at(1)],
      ["b", at(60)],
    ]);
    expect(result.totals).toMatchObject({ newsItems: 2, duplicateNews: 1, taken: 2 });
    expect(runBacktest(input({ news: [...items].reverse() }))).toEqual(result);
  });
});

describe("runBacktest input", () => {
  const run = (overrides: Parameters<typeof input>[0]) => () =>
    runBacktest(input({ news: [news("a", at(1))], ...overrides }));

  it.each([
    ["a size of 0", { rule: { ...RULE, sizeUsd: "0" } }, /rule.sizeUsd/],
    ["a size that is not a decimal", { rule: { ...RULE, sizeUsd: "abc" } }, /rule.sizeUsd/],
    ["a holding time of 0", { rule: { ...RULE, holdingMinutes: 0 } }, /rule.holdingMinutes/],
    ["a negative holding time", { rule: { ...RULE, holdingMinutes: -10 } }, /rule.holdingMinutes/],
    ["an importance of 101", { rule: { ...RULE, minImportance: 101 } }, /rule.minImportance/],
    ["a negative gap", { maxGapMinutes: -1 }, /maxGapMinutes/],
    ["a fractional gap", { maxGapMinutes: 1.5 }, /maxGapMinutes/],
    ["negative lamports", { cost: { networkFeeLamports: -1, solPriceUsd: "200" } }, /networkFeeLamports/],
    ["a SOL price of 0", { cost: { networkFeeLamports: 5000, solPriceUsd: "0" } }, /solPriceUsd/],
    ["a negative pool liquidity", { pool: { ...POOL, liquidityUsd: "-5" } }, /pool.liquidityUsd/],
  ])("throws a typed error for %s", (_name, overrides, message) => {
    expect(run(overrides)).toThrow(HeadlineInputError);
    expect(run(overrides)).toThrow(message);
  });

  it("reports every issue at once", () => {
    try {
      run({ rule: { ...RULE, sizeUsd: "0", holdingMinutes: 0 }, maxGapMinutes: -1 })();
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(HeadlineInputError);
      expect((error as HeadlineInputError).issues).toHaveLength(3);
    }
  });

  it("enters only on an exact open with a gap of 0", () => {
    const exact = runBacktest(input({ news: [news("a", at(1))], maxGapMinutes: 0 }));
    expect(only(exact.trades, "taken").exit.candleTime).toBe(at(11));
    const late = runBacktest(input({ news: [news("a", at(1, 1))], maxGapMinutes: 0 }));
    expect(only(late.trades, "no_price")).toMatchObject({ missing: "entry" });
  });
});
