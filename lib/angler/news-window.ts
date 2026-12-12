import { retryOnTimeout } from "@/lib/api/retry-timeout";
import type { NewsArgs, NewsItem, NewsPage } from "./news";

/**
 * Pages of 200 items read for one coin. A coin with more news than that is cut, and `coveredFrom` says from when.
 * The recorder and the report share it: in demo mode the report follows the cursor only as far as the recorder did.
 */
export const NEWS_MAX_PAGES = 3;

export type NewsWindow = {
  items: NewsItem[];
  /** The oldest time the items cover. The start of the window when every page was read, otherwise the oldest `published_at`. */
  coveredFrom: string;
  /** True when the pages ran out before the window did, so the news between `from` and `coveredFrom` is missing. */
  truncated: boolean;
};

/**
 * Pages are newest first. Reads at most `maxPages` pages with `loadPage` and says which part of the window they cover. A
 * page that times out is asked once more on its own: Angler's text search for a large company is sometimes slow on one
 * page, and the pages before it need not be read again.
 */
export async function collectNews(
  args: Omit<NewsArgs, "cursor">,
  maxPages: number,
  loadPage: (cursor: string | undefined) => Promise<NewsPage>,
): Promise<NewsWindow> {
  const items: NewsItem[] = [];
  let cursor: string | undefined;
  for (let read = 0; read < maxPages; read += 1) {
    const page = await retryOnTimeout(() => loadPage(cursor));
    items.push(...page.items);
    if (page.nextCursor === null) return { items, coveredFrom: args.from.toISOString(), truncated: false };
    cursor = page.nextCursor;
  }
  const oldest = items.at(-1)?.publishedAt;
  return { items, coveredFrom: new Date(oldest ?? args.to).toISOString(), truncated: true };
}
