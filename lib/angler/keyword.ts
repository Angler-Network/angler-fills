import type { NewsItem } from "./news";

/**
 * Items whose headline holds the keyword, any case. Only the headline is read, in English and as the publisher wrote it:
 * those are the texts the page shows next to a trade, so a trade can be checked against the keyword by eye. An empty
 * keyword keeps every item.
 */
export function newsWithKeyword<T extends Pick<NewsItem, "title" | "originalTitle">>(
  items: readonly T[],
  keyword: string,
): T[] {
  const wanted = keyword.trim().toLowerCase();
  if (wanted === "") return [...items];
  return items.filter((item) =>
    [item.title, item.originalTitle].some((text) => text?.toLowerCase().includes(wanted) === true),
  );
}
