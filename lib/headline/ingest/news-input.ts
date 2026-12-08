import type { NewsItem } from "@/lib/angler/news";
import type { NewsInput } from "@/lib/headline/types";

const MS_PER_SECOND = 1000;

/**
 * The engine takes unix seconds. A fractional second rounds up: the app knew the news at `ingestedAt` and not before, so
 * a candle that opens in the second before it must not be an entry. The id is text because the engine orders ids by text.
 */
export function toNewsInput(item: NewsItem): NewsInput {
  return {
    id: String(item.id),
    ingestedAt: Math.ceil(Date.parse(item.ingestedAt) / MS_PER_SECOND),
    importanceScore: item.importanceScore,
    late: item.late,
  };
}
