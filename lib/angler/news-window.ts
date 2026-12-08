import type { NewsArgs, NewsItem, NewsPage } from "./news";

export type NewsWindow = {
  items: NewsItem[];
  /** The oldest time the items cover. The start of the window when every page was read, otherwise the oldest `published_at`. */
  coveredFrom: string;
  /** True when the pages ran out before the window did, so the news between `from` and `coveredFrom` is missing. */
  truncated: boolean;
};

/** Pages are newest first. Reads at most `maxPages` pages with `loadPage` and says which part of the window they cover. */
export async function collectNews(
  args: Omit<NewsArgs, "cursor">,
  maxPages: number,
  loadPage: (cursor: string | undefined) => Promise<NewsPage>,
): Promise<NewsWindow> {
  const items: NewsItem[] = [];
  let cursor: string | undefined;
  for (let read = 0; read < maxPages; read += 1) {
    const page = await loadPage(cursor);
    items.push(...page.items);
    if (page.nextCursor === null) return { items, coveredFrom: args.from.toISOString(), truncated: false };
    cursor = page.nextCursor;
  }
  const oldest = items.at(-1)?.publishedAt;
  return { items, coveredFrom: new Date(oldest ?? args.to).toISOString(), truncated: true };
}
