import type { PricePoint } from "@/lib/shared/market/candle";
import "server-only";
import { normalizeSymbol } from "@/lib/angler/news/news";
import type { NewsWindow } from "@/lib/angler/news/news-window";
import { type MinuteWindow, ohlcvSchema } from "@/lib/coingecko/endpoints/ohlcv";
import { type Pool, poolSchema } from "@/lib/coingecko/endpoints/pool";
import { poolRequest } from "@/lib/coingecko/endpoints/pool-details";
import { poolCandlesRequest, type WalletWindow } from "@/lib/coingecko/endpoints/report-requests";
import type { AppConfig } from "@/lib/config/config";
import { firstCandleOpeningAtOrAfter, usableCandles } from "@/lib/shared/market/entry-exit";
import { CoingeckoError } from "@/lib/coingecko/errors";
import { SiteLimitError } from "@/lib/coingecko/site-limit";
import {
  isListed,
  type ListedToken,
  latencyEntry,
  type NewsLookup,
  newsBeforeSwap,
  type TradedToken,
  tradedToken,
  withinNewsAge,
} from "../../math/latency";
import { computeLatencyTotals } from "../../math/latency-totals";
import type { SwapCost } from "../../../shared/market/swap-cost";
import { getOrNull } from "@/lib/coingecko/get-or-null";
import type { Latency, LatencyEntry } from "../../schema/latency-schema";
import { type NewsRead, readNews, unavailableReason } from "./latency-news";
import { mapLimit } from "@/lib/shared/async/map-limit";
import { type Publication, publicationCandlePlan } from "../market/candle-plan";
import { cachedGet, type ReadCache } from "../cache/request-cache";
import { toMinuteCandles } from "../market/sol-fee-candles";
import { MS_PER_SECOND } from "@/lib/shared/time";

type Planned = { row: SwapCost; traded: TradedToken | null };

/** Every swap with the token its news is joined to. Unpriced swaps are not looked at: they have no fill to compare. */
async function plan(rows: readonly SwapCost[], config: AppConfig, cache: ReadCache): Promise<Planned[]> {
  const quoteAssets = new Set(config.quoteAssetAddresses);
  return Promise.all(
    rows.map(async (row) => {
      if (row.status !== "priced") return { row, traded: null };
      const pool: Pool | null = await getOrNull(
        cachedGet(cache, poolRequest(config.coingecko.network, row.swap.poolAddress), poolSchema, config),
      );
      return { row, traded: tradedToken(row.swap, pool, quoteAssets) };
    }),
  );
}

function listed(traded: TradedToken | null): ListedToken | null {
  return traded !== null && isListed(traded) ? traded : null;
}

function lookup(window: NewsWindow | undefined, token: ListedToken, swapTimestamp: number): NewsLookup | null {
  if (window === undefined) return null;
  const { symbol, name } = token.coin;
  return {
    item: newsBeforeSwap(window.items, { symbol, name }, swapTimestamp),
    coveredFrom: window.coveredFrom,
    truncated: window.truncated,
  };
}

/** One swap with the news before it, and the publication whose candles its price at publication needs, if any. */
type Joined = {
  planned: Planned;
  token: ListedToken | null;
  symbol: string | null;
  found: NewsLookup | null;
  publication: Publication | null;
};

function join({ row, traded }: Planned, news: NewsRead, config: AppConfig): Joined {
  const token = listed(traded);
  const symbol = token === null ? null : normalizeSymbol(token.coin.symbol);
  const found = token === null || symbol === null ? null : lookup(news.byCoin.get(symbol), token, row.swap.timestamp);
  const item = found?.item;
  const publication =
    token !== null && item && withinNewsAge(item, row.swap.timestamp, config.gauge.horizonMinutes)
      ? {
          poolAddress: row.swap.poolAddress,
          tokenAddress: token.address,
          publishedAt: Date.parse(item.publishedAt) / MS_PER_SECOND,
        }
      : null;
  return { planned: { row, traded }, token, symbol, found, publication };
}

/**
 * The price of the token at the first candle that opens at or after the publication, within the gap limit. The news is
 * optional data: a failed candle read (rate limit, 5xx, missing fixture, call budget) is the row's own outcome, not the report's.
 */
async function readPublication(
  publication: Publication,
  windowOf: (publication: Publication) => MinuteWindow,
  config: AppConfig,
  cache: ReadCache,
): Promise<PricePoint | "read_failed" | null> {
  const gap = config.marketPriceMaxGapMinutes;
  const request = poolCandlesRequest(
    config.coingecko.network,
    { poolAddress: publication.poolAddress, token: publication.tokenAddress },
    windowOf(publication),
  );
  try {
    const candles = toMinuteCandles(await getOrNull(cachedGet(cache, request, ohlcvSchema, config)));
    return firstCandleOpeningAtOrAfter(usableCandles(candles), publication.publishedAt, gap);
  } catch (error) {
    // The site-wide limit is the app's, not the row's: the report fails with a 429 and is not kept with rows missing.
    if (error instanceof CoingeckoError && !(error instanceof SiteLimitError)) return "read_failed";
    throw error;
  }
}

async function entryOf(
  { planned, symbol, found, publication }: Joined,
  windowOf: (publication: Publication) => MinuteWindow,
  news: NewsRead,
  config: AppConfig,
  cache: ReadCache,
): Promise<LatencyEntry> {
  return latencyEntry({
    row: planned.row,
    traded: planned.traded,
    news: found,
    newsNotRead: symbol === null ? undefined : news.unread.get(symbol),
    publication: publication === null ? null : await readPublication(publication, windowOf, config, cache),
    maxAgeMinutes: config.gauge.horizonMinutes,
  });
}

/**
 * The latency tax of the report's swaps: for each, the newest news about the token before it, the delay, and what the
 * delay cost against the price at publication. The news is read once per distinct symbol. A coin whose news cannot be
 * read is listed with the reason and its swaps are "news not read". Only when no coin can be read (no key, no
 * recording, Angler down) is the section unavailable. Neither fails the report.
 */
export async function buildLatency(
  rows: readonly SwapCost[],
  config: AppConfig,
  cache: ReadCache,
  window: WalletWindow,
): Promise<Latency> {
  const planned = await plan(rows, config, cache);
  let news: NewsRead;
  try {
    news = await readNews(
      planned.flatMap(({ traded }) => listed(traded)?.coin.symbol ?? []),
      config,
      window,
    );
  } catch (error) {
    const reason = unavailableReason(error);
    if (reason === null) throw error;
    return { status: "unavailable", reason };
  }
  const joined = planned.map((item) => join(item, news, config));
  const windowOf = publicationCandlePlan(
    joined.flatMap(({ publication }) => publication ?? []),
    config.marketPriceMaxGapMinutes,
  );
  const swaps = await mapLimit(joined, config.report.concurrency, (item) =>
    entryOf(item, windowOf, news, config, cache),
  );
  return {
    status: "ready",
    maxNewsAgeMinutes: config.gauge.horizonMinutes,
    news: {
      window: { from: news.range.from.toISOString(), to: news.range.to.toISOString() },
      coins: [...news.byCoin].map(([symbol, { coveredFrom, truncated }]) => ({ symbol, coveredFrom, truncated })),
      unreadCoins: [...news.unread].map(([symbol, reason]) => ({ symbol, reason })),
    },
    swaps,
    totals: computeLatencyTotals(swaps),
  };
}
