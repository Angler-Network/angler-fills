import { describe, expect, it } from "vitest";
import { Money } from "@/lib/money";
import { median, summarize } from "./summary";
import { candle, PARAMS, sampleItem } from "./test-helpers";

describe("median", () => {
  it("is the middle value, and the mean of the two middle values with an even count", () => {
    expect(median([new Money("0.9"), new Money("0.1"), new Money("0.5")])?.toFixed()).toBe("0.5");
    expect(median([new Money("0.1"), new Money("0.2"), new Money("0.4"), new Money("0.9")])?.toFixed()).toBe("0.3");
    expect(median([])).toBeNull();
  });
});

describe("summarize", () => {
  // Each item has its own price at the age of 9 minutes: shares 0.2, 0.4, 0.6, 0.8.
  const items = ["102", "104", "106", "108"].map((price, index) =>
    sampleItem({
      newsId: index,
      symbol: index < 2 ? "AAA" : "BBB",
      candles: [candle(0, "100"), candle(10, price), candle(60, "110")],
    }),
  );
  const age = 9 * 60;

  it("gives the median share and the tokens once the sample reaches the minimum", () => {
    expect(summarize(items, age, PARAMS)).toEqual({ size: 4, tokens: ["AAA", "BBB"], medianShare: "0.5" });
  });

  it("withholds the median below the minimum, and still says how many items there are", () => {
    const summary = summarize(items.slice(0, 2), age, PARAMS);
    expect(summary).toEqual({ size: 2, tokens: ["AAA"], medianShare: null });
  });

  it("counts the minimum itself as enough", () => {
    expect(summarize(items.slice(0, 3), age, PARAMS).medianShare).toBe("0.4");
  });

  it("leaves out an item with no price at that age", () => {
    const gap = sampleItem({ newsId: 9, candles: [candle(0, "100")] });
    expect(summarize([...items, gap], age, PARAMS).size).toBe(4);
  });
});
