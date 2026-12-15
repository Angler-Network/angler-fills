import type { NewsInput } from "../types";

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** A total order, so the same set of items gives the same result in any input order. */
export function compareNews(a: NewsInput, b: NewsInput): number {
  return (
    a.ingestedAt - b.ingestedAt ||
    compareText(a.id, b.id) ||
    b.importanceScore - a.importanceScore ||
    Number(a.late) - Number(b.late)
  );
}

/** By ingest time, then id. An id seen again is dropped: the item that reached the app first stays. */
export function distinctNews(news: readonly NewsInput[]): NewsInput[] {
  const seen = new Set<string>();
  return [...news].sort(compareNews).filter((item) => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}
