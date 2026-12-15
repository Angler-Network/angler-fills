import { describe, expect, it } from "vitest";
import { runBacktest } from "@/lib/headline/engine/backtest";
import { usableCloses } from "@/lib/shared/market/entry-exit";
import { input, MINUTE, minuteCandles, news, RULE } from "@/tests/support/headline-helpers";
import type { Rule } from "@/lib/headline/types";
import { BPS_SCALE, parseDecimal } from "@/lib/shared/money";
import { lateEntry, readToFirstCloseSpread } from "./late-entry";
import { spreadOf } from "./stats";

const DELAY = 5;
/** Headlines read at the open of these minute indexes: entry there, exit at +10 (RULE.holdingMinutes), late at +5. */
const STARTS = [10, 30, 50, 70, 90] as const;

type Case = {
  name: string;
  side?: Rule["side"];
  /** Close by minute index; every other minute closes at 1. */
  prices: Record<number, string>;
  /** Minute indexes with no candle. */
  missing?: number[];
  holdingMinutes?: number;
};

function run({ side = "buy", prices, missing = [], holdingMinutes = RULE.holdingMinutes }: Case) {
  const gone = new Set(missing.map((index) => MINUTE + index * 60));
  const candles = minuteCandles(120, prices).filter((candle) => !gone.has(candle.timestamp));
  const rule = { ...RULE, side, holdingMinutes };
  const result = runBacktest(
    input({ rule, candles, news: STARTS.map((start, index) => news(`n${index}`, MINUTE + start * 60)) }),
  );
  return {
    result,
    late: lateEntry({ trades: result.trades, candles: usableCloses(candles), side, delayMinutes: DELAY }),
  };
}

describe("lateEntry", () => {
  it.each<Case & { expected: { receipt: string; late: string; lateTime: number } }>([
    {
      name: "uses the close of the candle exactly the delay after the entry, not the next one",
      prices: { 15: "1.25", 16: "9", 20: "1.5" },
      expected: { receipt: "5000", late: "2000", lateTime: MINUTE + 15 * 60 },
    },
    {
      name: "turns the sign for a sell, in both scenarios",
      side: "sell",
      prices: { 15: "1.25", 20: "1.5" },
      expected: { receipt: "-5000", late: "-2000", lateTime: MINUTE + 15 * 60 },
    },
  ])("$name", (test) => {
    const { result, late } = run(test);
    const row = late.rows.find((each) => each.newsId === "n0");
    expect(row?.late).toEqual({ candleTime: test.expected.lateTime, price: test.prices[15] });
    expect(row?.grossAtReceiptBps).toBe(test.expected.receipt);
    expect(row?.grossLateBps).toBe(test.expected.late);
    const trade = result.trades.find((each) => each.newsId === "n0");
    // The receipt scenario is the trade the table shows, with the same exit candle.
    expect(trade && "grossReturn" in trade && parseDecimal(trade.grossReturn).times(BPS_SCALE).toFixed()).toBe(
      test.expected.receipt,
    );
    expect(row?.exit).toEqual(trade && "exit" in trade ? trade.exit : null);
  });

  it.each<Case & { excluded: { newsId: string; reason: string }[] }>([
    {
      name: "a missing candle at the delay, even with candles on both sides",
      prices: {},
      missing: [35],
      excluded: [{ newsId: "n1", reason: "no_candle" }],
    },
    {
      name: "a late candle at the exit",
      prices: {},
      holdingMinutes: DELAY,
      excluded: STARTS.map((_, index) => ({ newsId: `n${index}`, reason: "not_before_exit" })),
    },
  ])("leaves out of both groups $name", (test) => {
    const { late } = run(test);
    expect(late.excluded).toEqual({ n: test.excluded.length, items: test.excluded });
    expect(late.compared + late.excluded.n).toBe(late.priced);
    const ids = new Set(test.excluded.map((item) => item.newsId));
    expect(late.rows.filter((row) => ids.has(row.newsId))).toEqual([]);
  });

  it.each<{ name: string; prices: Record<number, string>; flipped: number }>([
    { name: "a move that changes sign", prices: { 15: "2", 20: "1.5" }, flipped: 1 },
    { name: "a late gross of zero", prices: { 15: "1.5", 20: "1.5" }, flipped: 0 },
    { name: "two moves that change sign", prices: { 15: "2", 20: "1.5", 35: "0.5", 40: "0.8" }, flipped: 2 },
    { name: "no change of sign", prices: { 15: "1.25", 20: "1.5" }, flipped: 0 },
  ])("counts $flipped flipped for $name", ({ prices, flipped }) => {
    expect(run({ name: "", prices }).late.flipped).toBe(flipped);
  });

  it("gives the spreadOf medians of the compared rows, and their difference", () => {
    // Receipt: +5000, -2000, +3000, +1000, +2000. Late: -2500, +6000, +1818.18..., -833.33..., +2000.
    const prices = { 15: "2", 20: "1.5", 35: "0.5", 40: "0.8", 55: "1.1", 60: "1.3", 75: "1.2", 80: "1.1", 100: "1.2" };
    const { late } = run({ name: "", prices: { ...prices, 95: "1" } });
    const median = (pick: "grossAtReceiptBps" | "grossLateBps") =>
      spreadOf(late.rows.map((row) => parseDecimal(row[pick]))).median;
    expect(late.compared).toBe(STARTS.length);
    expect(late.medianAtReceiptBps).toBe(median("grossAtReceiptBps"));
    expect(late.medianLateBps).toBe(median("grossLateBps"));
    expect([late.medianAtReceiptBps, late.medianLateBps, late.differenceOfMediansBps]).toEqual([
      "2000",
      "1818.1818",
      "-181.8182",
    ]);
  });

  it("counts the read-to-close seconds over every priced headline, left out or compared", () => {
    // News read at each candle's open: the entry candle opens at the read and closes 60 s later.
    const { late } = run({ name: "", prices: {}, missing: [35] });
    expect(late.compared).toBe(STARTS.length - 1);
    expect(late.readToFirstCloseSeconds).toEqual({ n: STARTS.length, median: "60", max: 60 });
  });
});

describe("readToFirstCloseSpread", () => {
  const T = MINUTE;
  /** A trade read `readOffset` s after T whose entry candle opens `entryMinute` minutes after T. */
  const trade = (readOffset: number, entryMinute: number) => ({
    ingestedAt: T + readOffset,
    entry: { candleTime: T + entryMinute * 60, price: "1" },
  });

  it.each([
    { name: "no trade", trades: [], expected: { n: 0, median: null, max: null } },
    // Read at :07, entry candle opens at the next minute and closes one minute later: 60 + 60 - 7.
    { name: "the exact seconds of one trade", trades: [trade(7, 1)], expected: { n: 1, median: "113", max: 113 } },
    {
      name: "an odd count, the middle value",
      trades: [trade(0, 0), trade(5, 4), trade(15, 1)],
      expected: { n: 3, median: "105", max: 295 },
    },
    {
      name: "an even count, the mean of the two middle values",
      trades: [trade(0, 0), trade(15, 1), trade(16, 1), trade(5, 4)],
      expected: { n: 4, median: "104.5", max: 295 },
    },
  ])("$name", ({ trades, expected }) => {
    expect(readToFirstCloseSpread(trades)).toEqual(expected);
  });
});
