import { parseDecimal } from "../../money";
import type { Latency, LatencyEntry, UnreadReason } from "../ingest/latency-schema";
import { HOURS_PER_DAY, MINUTES_PER_HOUR, SECONDS_PER_MINUTE } from "@/lib/time";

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
export function sortLatency(entries: readonly LatencyEntry[]): LatencyEntry[] {
  return [...entries].sort(compareEntries);
}

/** What the section says for a swap that has no delay cost. `news_not_covered` and `no_recent_news` add details in the cell. */
export const OUTCOME_TEXT: Record<
  Exclude<LatencyEntry["status"], "matched" | "no_publication_price" | "no_recent_news">,
  string
> = {
  no_news: "No news before this swap.",
  news_not_covered: "Not checked: the news pages read do not reach back to this swap.",
  news_not_read: "Not checked: the news of this token's coin could not be read, so nothing is claimed about it.",
  no_listed_coin:
    "No listed coin, news not matched. Coingecko links this token to no coin, so a headline about a coin with its ticker is not used.",
  quote_swap: "Both sides are quote assets: this swap trades no token.",
  swap_not_priced:
    "The swap is not priced in the report above (no market price, or an invalid amount), so there is no fill to compare.",
};

/**
 * The one line for the swaps of two quote assets, which trade no token and have no news to compare. They are counted
 * here and left out of the table, so a wallet of SOL/USDC swaps does not get a table of identical rows. Null: none.
 */
export function quoteSwapNote(total: number, quoteSwaps: number): string | null {
  if (quoteSwaps === 0) return null;
  if (quoteSwaps === total) {
    return `None of the ${total} ${total === 1 ? "swap trades" : "swaps trade"} a token (both sides are quote assets: SOL or a stablecoin), so there is no news to compare.`;
  }
  return `${quoteSwaps} of the ${total} swaps trade no token (both sides are quote assets: SOL or a stablecoin), so they have no news to compare and are not listed in the table.`;
}

/** The gauge's own limit is the article's age limit: past it the price move is the trend, not the article. */
export function noRecentNewsText(maxMinutes: number): string {
  return `No news within ${maxMinutes} min before this swap. The newest article is older, so its price move is the trend and not the delay: no cost is charged.`;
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
