import "server-only";
import { AnglerError } from "@/lib/angler/errors";
import { getNews, type NewsItem } from "@/lib/angler/news";
import { collectNews, NEWS_MAX_PAGES } from "@/lib/angler/news-window";
import { newsForToken } from "@/lib/angler/token-match";
import type { AppConfig } from "@/lib/config";
import type { HeadlineWindow } from "./window";

export type HeadlineNews = {
  /** Only the items about this token, by the name check. */
  items: NewsItem[];
  /** Items Angler returned for the symbol, before the name check. */
  fetched: number;
  coveredFrom: string;
  truncated: boolean;
  /** Why there is no news to read. A backtest then runs on no news and says so. */
  unavailable: string | null;
};

const NO_COIN = "Coingecko links this token to no listed coin, so its news cannot be matched to it.";
const NO_RECORDING = "Demo mode has no recorded news for this token. Run pnpm fixtures:record with ANGLER_API_KEY.";
const NO_KEY = "ANGLER_API_KEY is not set, so there is no news to read.";

function none(window: HeadlineWindow, unavailable: string): HeadlineNews {
  return { items: [], fetched: 0, coveredFrom: window.from.toISOString(), truncated: false, unavailable };
}

/**
 * The news of one token over the window, the pages the recorder reads (`NEWS_MAX_PAGES`), kept only when an item names
 * the token's listed coin (`newsForToken`: the symbol alone also matches another coin with the same ticker).
 */
export async function readHeadlineNews(
  symbol: string,
  coinName: string | null,
  window: HeadlineWindow,
  config: AppConfig,
): Promise<HeadlineNews> {
  if (coinName === null) return none(window, NO_COIN);
  const args = { coin: symbol, from: window.from, to: window.to };
  try {
    const news = await collectNews(args, NEWS_MAX_PAGES, (cursor) => getNews({ ...args, cursor }, config));
    const items = newsForToken(news.items, { symbol, name: coinName });
    return {
      items,
      fetched: news.items.length,
      coveredFrom: news.coveredFrom,
      truncated: news.truncated,
      unavailable: null,
    };
  } catch (error) {
    if (error instanceof AnglerError && error.kind === "fixture") return none(window, NO_RECORDING);
    if (error instanceof AnglerError && error.kind === "config") return none(window, NO_KEY);
    throw error;
  }
}
