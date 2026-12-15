import { describe, expect, it } from "vitest";
import type { BacktestResponse } from "@/lib/headline/schema/api";
import { funnelOf } from "./funnel";

const response = {
  token: { symbol: "JUP", coinName: "Jupiter" },
  news: { fetched: 196, named: 169, keywordExcluded: 0, matched: 35, askedMinImportance: 20, beforeCandles: 2 },
  result: {
    rule: { keyword: "" },
    totals: {
      taken: 17,
      blockedByCost: 1,
      blockedNoEdge: 2,
      noPrice: 10,
      skippedLate: 1,
      skippedOverlap: 1,
      duplicateNews: 0,
      belowImportance: 1,
    },
  },
} as unknown as Pick<BacktestResponse, "news" | "result" | "token">;

describe("funnelOf", () => {
  it("puts every linked headline in exactly one segment", () => {
    const { segments, lead } = funnelOf(response);
    expect(segments.reduce((sum, segment) => sum + segment.count, 0)).toBe(response.news.matched);
    expect(segments.map(({ key, count }) => [key, count])).toEqual([
      ["taken", 17],
      ["blocked", 1],
      ["no_edge", 2],
      ["no_price", 10],
      ["skipped", 2],
      ["not_run", 3],
    ]);
    expect(lead).toBe("196 headlines from Angler at importance 20 or more · 169 name Jupiter · 35 linked to it");
  });
});
