import { describe, expect, it } from "vitest";
import type { ByPublisher } from "@/lib/headline/study/publisher-schema";
import type { PricedTrade, TradeResult } from "@/lib/headline/types";
import { optionLabel, publisherOutFigures, publisherScopeLine } from "./publisher-out";

const view: ByPublisher = {
  baseline: { n: 33, medianBps: "3.2725" },
  domains: [
    { domain: "cryptobriefing.com", out: 12, left: 21, medianLeftBps: "0.5412", newsIds: [] },
    { domain: null, out: 2, left: 31, medianLeftBps: "-5.11", newsIds: [] },
    { domain: "only.com", out: 33, left: 0, medianLeftBps: null, newsIds: [] },
  ],
};

describe("publisherOutFigures", () => {
  it.each([
    [null, "Median gross move, none left out", "+0.03% (3.3 bps)", "33 of 33 headlines left"],
    [0, "Median gross move without cryptobriefing.com", "+0.01% (0.5 bps)", "21 of 33 headlines left"],
    [1, "Median gross move without no URL", "−0.05% (−5.1 bps)", "31 of 33 headlines left"],
    [2, "Median gross move without only.com", "no headlines left", "0 of 33 headlines left"],
  ])("domain %s", (index, label, value, leftText) => {
    const figures = publisherOutFigures(view, index === null ? null : (view.domains[index] ?? null));
    expect(figures).toEqual({
      label,
      value,
      leftText,
      baselineValue: "+0.03% (3.3 bps)",
      baselineText: "All 33 headlines, none left out",
    });
  });
});

describe("optionLabel and publisherScopeLine", () => {
  it("names the domain with its headlines, and the group with no link", () => {
    expect(view.domains.map(optionLabel)).toEqual(["cryptobriefing.com (12)", "no URL (2)", "only.com (33)"]);
  });

  it("counts the blocked headlines among the priced ones, and says none was executed", () => {
    const trades: TradeResult[] = [
      { status: "taken", newsId: "1" } as PricedTrade,
      { status: "blocked_by_cost", newsId: "2" } as PricedTrade,
      { status: "blocked_no_edge", newsId: "3" } as PricedTrade,
      { status: "skipped_late", newsId: "4", ingestedAt: 0, importanceScore: 1 },
    ];
    expect(publisherScopeLine(trades)).toBe(
      "Gross · historical · 0 executed. The rule blocked 2 of these 3 headlines.",
    );
  });
});
