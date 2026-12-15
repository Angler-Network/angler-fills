import type { NewsItem } from "@/lib/angler/news/news";
import type { NewsInput } from "@/lib/headline/types";
import { MS_PER_SECOND } from "@/lib/shared/time";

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
