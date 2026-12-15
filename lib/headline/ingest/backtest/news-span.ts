import type { NewsItem } from "@/lib/angler/news/news";
import { compareNews } from "@/lib/headline/engine/news";
import { toNewsInput } from "./news-input";

export type NewsBySpan = {
  /** Ingested at or after the oldest candle: the engine can look for an entry. */
  inside: NewsItem[];
  /** Ingested before the oldest candle. Counted once; never a trade row. With no candle at all, every item. */
  before: number;
};

/** Splits the news at the start of the candles (unix seconds), on the ingest time the engine uses. */
export function splitByCandleSpan(items: readonly NewsItem[], coveredFrom: number | null): NewsBySpan {
  const inside = items.filter((item) => coveredFrom !== null && toNewsInput(item).ingestedAt >= coveredFrom);
  return { inside, before: items.length - inside.length };
}

/**
 * The item of each id the engine keeps: the earliest ingested, in the engine's own order (`compareNews`). A page's article
 * is the one of the news item the trade was made on, so a repeated id shows the same item the engine ran.
 */
export function articlesById(items: readonly NewsItem[]): Map<string, NewsItem> {
  const ranked = items
    .map((item) => ({ item, input: toNewsInput(item) }))
    .sort((a, b) => compareNews(a.input, b.input));
  const byId = new Map<string, NewsItem>();
  for (const { item, input } of ranked) if (!byId.has(input.id)) byId.set(input.id, item);
  return byId;
}
