import { describe, expect, it } from "vitest";
import { Money } from "@/lib/shared/money";
import { median, summarize } from "./summary";
import { candle, PARAMS, sampleItem } from "@/tests/support/gauge-helpers";

describe("median", () => {
  it.each([
    [["0.9", "0.1", "0.5"], "0.5"],
    [["0.1", "0.2", "0.4", "0.9"], "0.3"],
  ])("%j is %s", (values, expected) => {
    expect(median(values.map((value) => new Money(value)))?.toFixed()).toBe(expected);
  });
});

describe("summarize", () => {
  // Shares at the age of 9 minutes: 0.2, 0.4, 0.6, 0.8. Two tokens share the ticker AAA and differ by mint.
  const items = ["102", "104", "106", "108"].map((price, index) =>
    sampleItem({
      newsId: index,
      mint: ["mint-1", "mint-1", "mint-2", "mint-3"][index] as string,
      symbol: index < 3 ? "AAA" : "BBB",
      candles: [candle(0, "100"), candle(10, price), candle(60, "110")],
    }),
  );
  const age = 9 * 60;

  it("gives the median and counts the tokens by mint, not by ticker", () => {
    expect(summarize(items, age, PARAMS)).toEqual({
      size: 4,
      tokens: [
        { mint: "mint-1", symbol: "AAA" },
        { mint: "mint-2", symbol: "AAA" },
        { mint: "mint-3", symbol: "BBB" },
      ],
      medianShare: "0.5",
    });
  });

  it("withholds the median under the minimum, gives it at the minimum, and skips an item with no price at that age", () => {
    expect(summarize(items.slice(0, 2), age, PARAMS)).toMatchObject({ size: 2, medianShare: null });
    expect(summarize(items.slice(0, 3), age, PARAMS).medianShare).toBe("0.4");
    const gap = sampleItem({ candles: [candle(0, "100")] });
    expect(summarize([...items, gap], age, PARAMS).size).toBe(4);
  });
});
