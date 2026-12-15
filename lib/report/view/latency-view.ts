import { formatCount, formatDuration, formatUsd } from "@/lib/shared/format";
import { parseDecimal } from "../../shared/money";
import type { Latency, LatencyEntry, UnreadReason } from "../ingest/latency-schema";
import { HOURS_PER_DAY, MINUTES_PER_HOUR, SECONDS_PER_MINUTE } from "@/lib/shared/time";

/** Whole seconds as the two largest units: `2 d 3 h`, `5 min 12 s`, `42 s`. The exact seconds belong in a tooltip. */
export function formatDelay(seconds: string): string {
  const total = parseDecimal(seconds).toDecimalPlaces(0).toNumber();
  const minutes = Math.floor(total / SECONDS_PER_MINUTE);
  const hours = Math.floor(minutes / MINUTES_PER_HOUR);
  const days = Math.floor(hours / HOURS_PER_DAY);
  if (days > 0) return `${days} d ${hours % HOURS_PER_DAY} h`;
  if (hours > 0) return `${hours} h ${minutes % MINUTES_PER_HOUR} min`;
  if (minutes > 0) return `${minutes} min ${total % SECONDS_PER_MINUTE} s`;
  return `${total} s`;
}

const STATUS_ORDER: Record<LatencyEntry["status"], number> = {
  matched: 0,
  no_publication_price: 1,
  no_recent_news: 2,
  no_news: 3,
  news_not_covered: 4,
  news_not_read: 5,
  no_listed_coin: 6,
  quote_swap: 7,
  swap_not_priced: 8,
};

function compareText(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

function compareEntries(a: LatencyEntry, b: LatencyEntry): number {
  const byStatus = STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
  if (byStatus !== 0) return byStatus;
  if (a.status === "matched" && b.status === "matched") {
    const byCost = parseDecimal(b.delayCostUsd).cmp(a.delayCostUsd);
    if (byCost !== 0) return byCost;
  }
  return a.swap.timestamp - b.swap.timestamp || compareText(a.swap.txSignature, b.swap.txSignature);
}

/** Swaps with a delay cost first, the dearest on top; then the other outcomes, so no swap is hidden. */
export function sortLatency<T extends LatencyEntry>(entries: readonly T[]): T[] {
  return [...entries].sort(compareEntries);
}

export const UNREAD_TEXT: Record<UnreadReason, string> = {
  rate_limited: "Angler limited the calls, so the news was not read",
  failed: "the read from Angler failed",
  not_recorded: "the demo recording holds no news for this coin",
  over_budget: "skipped: the report's Angler call budget (LATENCY_NEWS_MAX_CALLS) was spent",
};

export const PUBLICATION_TEXT: Record<Extract<LatencyEntry, { status: "no_publication_price" }>["reason"], string> = {
  no_candle:
    "No candle at publication: no minute candle of the token opens at or after the article's published time within the gap limit, so there is no delay cost.",
  after_swap:
    "No candle between publication and the swap: the first candle at or after the publication opens after the swap, so there is no price before the fill.",
  read_failed: "The candles at publication could not be read, so there is no delay cost for this swap.",
};

export const UNAVAILABLE_TEXT: Record<Extract<Latency, { status: "unavailable" }>["reason"], string> = {
  no_angler_key: "The news is not available: this server has no ANGLER_API_KEY.",
  no_news_recording: "The news is not available: the demo fixtures hold no recorded news for this wallet's tokens.",
  news_failed: "The news could not be read from Angler. The report above is not affected.",
};

type ReadyLatency = Extract<Latency, { status: "ready" }>;

/** The swaps that came within the news window of a headline: the ones with a delay and the ones whose publication price is missing. */
export type NewsMatch = Extract<LatencyEntry, { status: "matched" | "no_publication_price" }>;

function isNewsMatch(entry: LatencyEntry): entry is NewsMatch {
  return entry.status === "matched" || entry.status === "no_publication_price";
}

function costClause(totals: ReadyLatency["totals"]): string {
  if (totals.swapsWithDelayCost === 0) return "";
  const cost = parseDecimal(totals.totalDelayCostUsd);
  const amount = formatUsd(cost.abs());
  const what = cost.isZero()
    ? "paid the price at publication"
    : `paid ${amount} ${cost.gt(0) ? "more" : "less"} than the price at publication`;
  const counted =
    totals.swapsWithDelayCost < totals.swapsWithNews ? ` (counted on ${totals.swapsWithDelayCost} of them)` : "";
  return ` and ${what}${counted}`;
}

export type NewsOverview = { kind: "none"; text: string } | { kind: "matches"; text: string; entries: NewsMatch[] };

/**
 * What the news section says first. With no swap inside the window of a headline, one line. Otherwise one sentence
 * (how many swaps, how long after a headline, what they paid against the price at publication) and the swaps it counts.
 */
export function newsOverview(latency: ReadyLatency): NewsOverview {
  const matches = latency.swaps.filter(isNewsMatch);
  if (matches.length === 0) {
    return { kind: "none", text: `No swap of this wallet came within ${latency.maxNewsAgeMinutes} min of a headline.` };
  }
  const delays = matches.map((entry) => parseDecimal(entry.delaySeconds).toNumber());
  const [fastest, slowest] = [Math.min(...delays), Math.max(...delays)];
  const range =
    fastest === slowest ? formatDuration(fastest) : `${formatDuration(fastest)} to ${formatDuration(slowest)}`;
  return {
    kind: "matches",
    text: `${formatCount(matches.length, "swap")} came ${range} after a headline${costClause(latency.totals)}.`,
    entries: sortLatency(matches),
  };
}

/** How the swaps outside the window were left out, so the count of the swaps with news can be checked against the wallet's. */
export function otherSwapsNote(latency: ReadyLatency): string | null {
  const { totals, maxNewsAgeMinutes } = latency;
  const parts = [
    [totals.swapsWithoutNews, "no news before the swap"],
    [totals.swapsWithoutRecentNews, `no news within ${maxNewsAgeMinutes} min`],
    [totals.swapsNewsNotCovered, "not checked: the news read does not reach back"],
    [totals.swapsNewsNotRead, "not checked: the news was not read"],
    [totals.swapsWithoutListedCoin, "no listed coin"],
    [totals.quoteSwaps, "trade no token"],
    [totals.swapsNotPriced, "not priced"],
  ].filter(([count]) => count !== 0);
  return parts.length === 0 ? null : `The other swaps: ${parts.map(([count, what]) => `${count} ${what}`).join(", ")}.`;
}
