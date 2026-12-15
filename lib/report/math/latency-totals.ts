import { Money, parseDecimal, toDecimalString } from "../../shared/money";
import type { LatencyEntry, LatencyTotals } from "../schema/latency-schema";

const HALF = 2;

/**
 * The median of the delays in seconds. With an even count, the mean of the two middle values. Null with none.
 * Exact: the values are decimal strings and the mean is worked out with decimal.js.
 */
export function medianDelay(delays: readonly string[]): string | null {
  const sorted = delays.map(parseDecimal).sort((a, b) => a.comparedTo(b));
  const middle = Math.floor(sorted.length / HALF);
  const upper = sorted[middle];
  if (upper === undefined) return null;
  if (sorted.length % HALF === 1) return toDecimalString(upper);
  const lower = sorted[middle - 1];
  return toDecimalString((lower ?? upper).plus(upper).div(HALF));
}

/** Counts of every outcome, the median delay of the swaps that have news, and the sum of their delay costs. */
export function computeLatencyTotals(entries: readonly LatencyEntry[]): LatencyTotals {
  const count = (status: LatencyEntry["status"]) => entries.filter((entry) => entry.status === status).length;
  const delays: string[] = [];
  let totalDelayCost = new Money(0);
  for (const entry of entries) {
    if (entry.status === "matched" || entry.status === "no_publication_price") delays.push(entry.delaySeconds);
    if (entry.status === "matched") totalDelayCost = totalDelayCost.plus(entry.delayCostUsd);
  }
  return {
    swaps: entries.length,
    swapsWithNews: delays.length,
    swapsWithDelayCost: count("matched"),
    swapsWithoutPublicationPrice: count("no_publication_price"),
    swapsWithoutRecentNews: count("no_recent_news"),
    swapsWithoutNews: count("no_news"),
    swapsNewsNotCovered: count("news_not_covered"),
    swapsNewsNotRead: count("news_not_read"),
    swapsWithoutListedCoin: count("no_listed_coin"),
    quoteSwaps: count("quote_swap"),
    swapsNotPriced: count("swap_not_priced"),
    medianDelaySeconds: medianDelay(delays),
    totalDelayCostUsd: toDecimalString(totalDelayCost),
  };
}
