import "server-only";
import { AnglerError } from "@/lib/angler/errors";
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

function none(window: HeadlineWindow, unavailable: string): HeadlineNews {
  return { items: [], fetched: 0, named: 0, coveredFrom: window.from.toISOString(), truncated: false, unavailable };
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

/** The news of one token over the window, the pages the recorder reads (`NEWS_MAX_PAGES`), by `newsOfToken`. */
export async function readHeadlineNews(
  token: NewsToken,
  coin: Coin | null,
  window: HeadlineWindow,
  config: AppConfig,
  loadPage: (args: NewsArgs, config: AppConfig) => Promise<NewsPage> = getNews,
): Promise<HeadlineNews> {
  const native = token.address === config.solMint;
  if (!native && coin === null) return none(window, missingCoin(token.coinId));
  const args = { coin: token.symbol, from: window.from, to: window.to };
  try {
    const news = await collectNews(args, NEWS_MAX_PAGES, (cursor) => loadPage({ ...args, cursor }, config));
    return {
      items: newsOfToken(news.items, token, coin, config),
      fetched: news.items.length,
      named: newsOfToken(news.items, token, coin, config, 0).length,
      coveredFrom: news.coveredFrom,
      truncated: news.truncated,
      unavailable: null,
    };
  } catch (error) {
    const reason = error instanceof AnglerError ? unreadable(error) : null;
    if (reason !== null) return none(window, reason);
    throw error;
  }
}
