import { describe, expect, it } from "vitest";
import { runBacktest } from "./backtest";
import { suggestMinImportance } from "./suggest";
import { at, input, minuteCandles, news, RULE } from "@/tests/support/headline-helpers";

const CANDLES = minuteCandles(120);

describe("suggestMinImportance", () => {
  const cases = [
    {
      name: "the highest importance, floored, and the trades it gives",
      news: [news("a", at(1), { importanceScore: 38.6 }), news("b", at(30), { importanceScore: 20 })],
      expected: { minImportance: 38, trades: 1 },
    },
    {
      name: "two trades when two items share the highest importance",
      news: [news("a", at(1), { importanceScore: 40 }), news("b", at(30), { importanceScore: 40 })],
      expected: { minImportance: 40, trades: 2 },
    },
    {
      name: "the next score down when the highest item takes no trade (late)",
      news: [news("a", at(1), { importanceScore: 40, late: true }), news("b", at(30), { importanceScore: 30 })],
      expected: { minImportance: 30, trades: 1 },
    },
    {
      name: "the next score down when the highest item has no exit candle yet",
      news: [news("a", at(119), { importanceScore: 45 }), news("b", at(30), { importanceScore: 25 })],
      expected: { minImportance: 25, trades: 1 },
    },
    {
      name: "the highest score that takes a trade, not a lower one",
      news: [
        news("a", at(1), { importanceScore: 40, late: true }),
        news("b", at(30), { importanceScore: 35 }),
        news("c", at(60), { importanceScore: 20 }),
      ],
      expected: { minImportance: 35, trades: 1 },
    },
    { name: "nothing without news", news: [], expected: null },
    {
      name: "nothing when even the highest item takes no trade (it arrived too late)",
      news: [news("a", at(1), { importanceScore: 40, late: true })],
      expected: null,
    },
  ];

  it.each(cases)("gives $name", ({ news: items, expected }) => {
    const request = input({ rule: { ...RULE, minImportance: 90 }, candles: CANDLES, news: items });
    expect(runBacktest(request).trades).toHaveLength(0);
    expect(suggestMinImportance(request, runBacktest(request))).toEqual(expected);
  });

  it("gives nothing when every item is blocked by the cost limit", () => {
    const rule = { ...RULE, minImportance: 90, maxCostBps: "1" };
    const request = input({ rule, candles: CANDLES, news: [news("a", at(1), { importanceScore: 40 })] });
    expect(suggestMinImportance(request, runBacktest(request))).toBeNull();
  });

  it("gives nothing when the rule already lists a trade", () => {
    const request = input({ candles: CANDLES, news: [news("a", at(1), { importanceScore: 80 })] });
    expect(suggestMinImportance(request, runBacktest(request))).toBeNull();
  });
});
