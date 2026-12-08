import { describe, expect, it } from "vitest";
import { newsCounts } from "./news-counts";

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
