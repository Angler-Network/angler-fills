import type { BacktestResponse } from "@/lib/headline/schema/api";
import { newsSubject } from "./news-subject";

type NewsCount = { label: string; value: number; hint: string };

/** How many of the items Angler returned count for the token, and the rule that decides it, as the page states it. */
export function linkRuleText(news: BacktestResponse["news"], token: BacktestResponse["token"]): string {
  const subject = newsSubject(token);
  const entity = token.stock ? "company" : "coin";
  return `${news.fetched} items for ${subject.asked}, ${news.named} that ${subject.named}, ${news.matched} linked to it: only items whose ${entity} Angler scored at ${news.minCoinConfidence} or more count, which leaves out a namesake or a passing mention.`;
}

/**
 * The news counters of the totals, from the items that name the coin down to the ones the rule could trade. The first
 * is every item about the coin in the window, so the totals agree with the sources block and the message above them.
 * The engine only ever saw the items ingested inside the candle span, so its own counts start after the second.
 */
export function newsCounts({ news, result }: Pick<BacktestResponse, "news" | "result">): NewsCount[] {
  const { totals } = result;
  return [
    { label: "News items", value: news.matched, hint: "About the coin, in the window" },
    {
      label: "Before the first candle",
      value: news.beforeCandles,
      hint: "Ingested before the price series starts: no entry price, not run",
    },
    {
      label: "Below the importance",
      value: totals.belowImportance,
      hint: "Of the rest, under the minimum: not listed",
    },
    { label: "Repeated ids", value: totals.duplicateNews, hint: "Dropped, the earliest ingest time stays" },
  ];
}

/** What became of the items the rule could trade, one count per outcome. */
export function tradeCounts(totals: BacktestResponse["result"]["totals"]): NewsCount[] {
  return [
    { label: "Taken", value: totals.taken, hint: "In the figures above" },
    { label: "Blocked by cost", value: totals.blockedByCost, hint: "Estimated above the limit: not in the totals" },
    {
      label: "Blocked: no edge",
      value: totals.blockedNoEdge,
      hint: "The rule's median move is below its cost: not in the totals",
    },
    { label: "No price", value: totals.noPrice, hint: "No candle near the entry or the exit" },
    { label: "Skipped, late", value: totals.skippedLate, hint: "Read by Angler long after publication" },
    { label: "Skipped, trade open", value: totals.skippedOverlap, hint: "Ingested while a trade was open" },
  ];
}
