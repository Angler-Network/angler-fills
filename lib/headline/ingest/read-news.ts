import "server-only";
import { AnglerError } from "@/lib/angler/errors";
import { newsWithKeyword } from "@/lib/angler/keyword";
import { getNews, type NewsArgs, type NewsItem, type NewsPage } from "@/lib/angler/news";
import { collectNews, NEWS_MAX_PAGES } from "@/lib/angler/news-window";
import { newsForSymbol, newsForToken } from "@/lib/angler/token-match";
import type { Coin } from "@/lib/coingecko/coin";
import type { AppConfig } from "@/lib/config";
import type { HeadlineWindow } from "./window";

export type HeadlineNews = {
  /** Only the items linked to this token: the name check and Angler's score of the coin (`HEADLINE_MIN_COIN_CONFIDENCE`). */
  items: NewsItem[];
  /** Items Angler returned for the symbol, before the name check. */
  fetched: number;
  /** Items that pass the name check, linked or not. */
  named: number;
  /** Linked items the rule's keyword left out. 0 without a keyword. */
  keywordExcluded: number;
  coveredFrom: string;
  truncated: boolean;
  /** Why there is no news to read. A backtest then runs on no news and says so. */
  unavailable: string | null;
};

export type NewsToken = {
  address: string;
  symbol: string;
  /** The `coingecko_coin_id` of the token, when it has one. */
  coinId: string | undefined;
};

/** No news, for a reason the page states: the backtest then runs on none. */
export function unavailableNews(window: HeadlineWindow, unavailable: string): HeadlineNews {
  return {
    items: [],
    fetched: 0,
    named: 0,
    keywordExcluded: 0,
    coveredFrom: window.from.toISOString(),
    truncated: false,
    unavailable,
  };
}

export function missingCoin(coinId: string | undefined): string {
  return coinId === undefined
    ? "Coingecko links this token to no listed coin, so its news cannot be matched to it."
    : `Coingecko has no coin with the id ${coinId} that it links to this token, so its news cannot be matched to it.`;
}

function unreadable(error: AnglerError): string | null {
  if (error.kind === "fixture") return `Demo mode cannot read the recorded news: ${error.detail}`;
  if (error.kind === "config") return `The news cannot be read: ${error.detail}.`;
  return null;
}

/**
 * Kept only when an item names the token's listed coin (`newsForToken`: the symbol alone also matches another coin with
 * the same ticker) and Angler scored that coin at `minConfidence` or more. The network's native mint is the one exception
 * and matches on the symbol (`newsForSymbol`), because its coin is "Wrapped SOL" at Coingecko and "Solana" at Angler.
 */
export function newsOfToken(
  items: NewsItem[],
  token: NewsToken,
  coin: Coin | null,
  config: AppConfig,
  minConfidence = config.headline.minCoinConfidence,
): NewsItem[] {
  return token.address === config.solMint || coin === null
    ? newsForSymbol(items, token.symbol, minConfidence)
    : newsForToken(items, { symbol: token.symbol, name: coin.name }, minConfidence);
}

export type NewsReadOptions = {
  /** Sent to Angler, which then returns only items scored at or above it. */
  minImportance?: number;
  /** Pages of 200 items to read at most. Default `NEWS_MAX_PAGES`. */
  maxPages?: number;
  /** Only the items whose headline holds this text are kept. Default: none. */
  keyword?: string;
};

/** The news of one token over the window, by `newsOfToken`. The recorder passes its own `loadPage`, which writes each page. */
export async function readHeadlineNews(
  token: NewsToken,
  coin: Coin | null,
  window: HeadlineWindow,
  config: AppConfig,
  loadPage: (args: NewsArgs, config: AppConfig) => Promise<NewsPage> = getNews,
  { minImportance, maxPages = NEWS_MAX_PAGES, keyword = "" }: NewsReadOptions = {},
): Promise<HeadlineNews> {
  const native = token.address === config.solMint;
  if (!native && coin === null) return unavailableNews(window, missingCoin(token.coinId));
  const args = { coin: token.symbol, from: window.from, to: window.to, minImportance };
  try {
    const news = await collectNews(args, maxPages, (cursor) => loadPage({ ...args, cursor }, config));
    const linked = newsOfToken(news.items, token, coin, config);
    const items = newsWithKeyword(linked, keyword);
    return {
      items,
      keywordExcluded: linked.length - items.length,
      fetched: news.items.length,
      named: newsOfToken(news.items, token, coin, config, 0).length,
      coveredFrom: news.coveredFrom,
      truncated: news.truncated,
      unavailable: null,
    };
  } catch (error) {
    const reason = error instanceof AnglerError ? unreadable(error) : null;
    if (reason !== null) return unavailableNews(window, reason);
    throw error;
  }
}

/**
 * The highest importance among the newest items Angler has for the token at any importance (one page), when the rule's
 * minimum found none: the page then offers it. Null when there is none or the news cannot be read.
 */
export async function highestImportanceAvailable(
  token: NewsToken,
  coin: Coin | null,
  window: HeadlineWindow,
  config: AppConfig,
): Promise<number | null> {
  const news = await readHeadlineNews(token, coin, window, config, undefined, { minImportance: 0, maxPages: 1 });
  return news.items.reduce<number | null>((highest, item) => Math.max(highest ?? 0, item.importanceScore), null);
}
