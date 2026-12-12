import { describe, expect, it } from "vitest";
import { newsCounts, tradeCounts } from "./news-counts";

const response = (matched: number, beforeCandles: number, newsItems: number, belowImportance: number) =>
  ({
    news: { matched, beforeCandles },
    result: { totals: { newsItems, belowImportance, duplicateNews: 0 } },
  }) as Parameters<typeof newsCounts>[0];

describe("newsCounts", () => {
  it.each([
    ["every item ingested before the candles start (the engine saw none)", response(3, 3, 0, 0), [3, 3, 0, 0]],
    ["items inside the span, some under the minimum", response(10, 2, 8, 5), [10, 2, 5, 0]],
  ])("counts %s", (_name, input, values) => {
    expect(newsCounts(input).map((count) => count.value)).toEqual(values);
  });
});

describe("tradeCounts", () => {
  it("gives each outcome its own total, so no count shows another's number", () => {
    const totals = { taken: 1, blockedByCost: 2, blockedNoEdge: 6, noPrice: 3, skippedLate: 4, skippedOverlap: 5 };
    expect(tradeCounts(totals as Parameters<typeof tradeCounts>[0])).toEqual([
      expect.objectContaining({ label: "Taken", value: 1 }),
      expect.objectContaining({ label: "Blocked by cost", value: 2 }),
      expect.objectContaining({ label: "Blocked: no edge", value: 6 }),
      expect.objectContaining({ label: "No price", value: 3 }),
      expect.objectContaining({ label: "Skipped, late", value: 4 }),
      expect.objectContaining({ label: "Skipped, trade open", value: 5 }),
    ]);
  });
});
