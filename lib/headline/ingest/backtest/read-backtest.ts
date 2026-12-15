import "server-only";
import type { NewsArgs, NewsPage } from "@/lib/angler/news/news";
import type { AppConfig } from "@/lib/config/config";
import { tokenSide } from "@/lib/spot/pools/pools";
import { MS_PER_SECOND } from "@/lib/shared/time";
import { type CandleRead, planHeadlineWindows, readCandleWindows } from "../candle-windows";
import { toNewsInput } from "./news-input";
import { type HeadlineNews, readHeadlineNews, unavailableNews } from "../read-news";
import { readSolPrice, type Get, type SolPrice, type TokenRead } from "../read-market";
import type { HeadlineWindow } from "../window";

export type BacktestRead = {
  news: HeadlineNews;
  candles: CandleRead;
  /** Null when no SOL pool has a price: the network fee is then left out. */
  sol: SolPrice | null;
};

export type BacktestReadArgs = {
  window: HeadlineWindow;
  /** What Angler is asked for: the rule's minimum live, the recording's floor in demo mode. */
  newsMinImportance: number;
  get: Get;
  /** The recorder passes a loader that writes each page. */
  loadNewsPage?: (args: NewsArgs, config: AppConfig) => Promise<NewsPage>;
  /** Only the news whose headline holds this text is kept. Empty: all of it. */
  keyword: string;
  /** Set when the news cannot be read for a reason the page states, in place of a read. */
  newsUnavailable?: string;
};

/**
 * Everything one backtest reads for a token whose pool and coin are known: its news (Angler is asked for the rule's
 * minimum, so the pages hold headlines the rule can trade), one window of minute candles around each headline (headlines
 * that are close share a call, at most `HEADLINE_MAX_COINGECKO_CALLS` calls) and the SOL price of the network fee. The route
 * and the fixture recorder both call it, so the recorder writes exactly the requests the demo reads.
 */
export async function readBacktest(
  found: TokenRead,
  config: AppConfig,
  { window, newsMinImportance, keyword, get, loadNewsPage, newsUnavailable }: BacktestReadArgs,
): Promise<BacktestRead> {
  const { headline } = config;
  const news =
    newsUnavailable === undefined
      ? await readHeadlineNews(found.token, found.coin, window, config, loadNewsPage, {
          minImportance: newsMinImportance,
          maxPages: headline.newsMaxPages,
          keyword,
        })
      : unavailableNews(window, newsUnavailable);
  const tradable = news.items.filter((item) => !item.late).map((item) => toNewsInput(item).ingestedAt);
  const windows = planHeadlineWindows(tradable, config.marketPriceMaxGapMinutes, headline.chartMarginMinutes);
  const candles = await readCandleWindows(
    windows,
    headline.maxCoingeckoCalls,
    {
      poolAddress: found.pool.address,
      side: tokenSide(found.pool, found.token.address),
      network: config.coingecko.network,
      concurrency: headline.candleConcurrency,
    },
    get,
  );
  const sol = await readSolPrice(config, Math.floor(window.to.getTime() / MS_PER_SECOND), get);
  return { news, candles, sol };
}
