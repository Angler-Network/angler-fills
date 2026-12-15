import type { BacktestResponse } from "@/lib/headline/schema/api";
import type { TradeResult } from "@/lib/headline/types";
import { newsSubject } from "./news-subject";

export type FunnelSegment = {
  key: "taken" | "blocked" | "no_edge" | "no_price" | "skipped" | "not_run";
  label: string;
  count: number;
  /** The trade rows behind the segment. Empty for items that never reached the engine as a row. */
  statuses: readonly TradeResult["status"][];
};

export type Funnel = {
  /** What Angler returned, and how much of it is about the coin. */
  lead: string;
  /** Splits the headlines linked to the coin by what became of them: every one is in exactly one segment. */
  segments: FunnelSegment[];
};

/** Headlines Angler returned for the rule, down to what each linked headline became. */
export function funnelOf({ news, result, token }: Pick<BacktestResponse, "news" | "result" | "token">): Funnel {
  const { totals } = result;
  const subject = newsSubject(token);
  const { keyword } = result.rule;
  const withKeyword = keyword === "" ? "" : ` · ${news.matched} with "${keyword}" in the headline`;
  return {
    lead: `${news.fetched} headlines from Angler at importance ${news.askedMinImportance} or more · ${news.named} ${subject.named} · ${news.matched + news.keywordExcluded} linked to it${withKeyword}`,
    segments: [
      { key: "taken", label: "Traded", count: totals.taken, statuses: ["taken"] },
      { key: "blocked", label: "Blocked by cost", count: totals.blockedByCost, statuses: ["blocked_by_cost"] },
      { key: "no_edge", label: "Blocked: no edge", count: totals.blockedNoEdge, statuses: ["blocked_no_edge"] },
      { key: "no_price", label: "No price", count: totals.noPrice, statuses: ["no_price"] },
      {
        key: "skipped",
        label: "Skipped",
        count: totals.skippedLate + totals.skippedOverlap,
        statuses: ["skipped_late", "skipped_overlap"],
      },
      {
        key: "not_run",
        label: "Not run",
        count: news.beforeCandles + totals.duplicateNews + totals.belowImportance,
        statuses: [],
      },
    ],
  };
}
