import { describe, expect, it } from "vitest";
import { runBacktest } from "./backtest";
import { suggestMinImportance } from "./suggest";
import { at, input, minuteCandles, news, RULE } from "./test-helpers";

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

  it("gives nothing when the rule already lists a trade", () => {
    const request = input({ candles: CANDLES, news: [news("a", at(1), { importanceScore: 80 })] });
    expect(suggestMinImportance(request, runBacktest(request))).toBeNull();
  });
});
