import "server-only";
import { normalizeSymbol } from "@/lib/angler/news";
import type { NewsWindow } from "@/lib/angler/news-window";
import { ohlcvSchema } from "@/lib/coingecko/ohlcv";
import { type Pool, poolSchema } from "@/lib/coingecko/pool";
import { poolRequest } from "@/lib/coingecko/pool-details";
import { publicationCandlesRequest, type WalletWindow } from "@/lib/coingecko/report-requests";
import type { AppConfig } from "@/lib/config";
import { firstCandleOpeningAtOrAfter, usableCandles } from "@/lib/headline/entry-exit";
import type { PricePoint } from "@/lib/headline/types";
import { CoingeckoError } from "@/lib/coingecko/errors";
import {
  isListed,
  type ListedToken,
  latencyEntry,
  type NewsLookup,
  newsBeforeSwap,
  type TradedToken,
  tradedToken,
  withinNewsAge,
} from "../latency";
import { computeLatencyTotals } from "../latency-totals";
import type { SwapCost } from "../swap-cost";
import { getOrNull } from "@/lib/coingecko/get-or-null";
import type { Latency, LatencyEntry } from "./latency-schema";
import { type NewsRead, readNews, unavailableReason } from "./latency-news";
import { mapLimit } from "@/lib/map-limit";
import { cachedGet, type ReadCache } from "./request-cache";
import { toMinuteCandles } from "./sol-fee-candles";
import { MS_PER_SECOND } from "@/lib/time";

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

/**
 * The price of the token at the first candle that opens at or after the publication, within the gap limit. The news is
 * optional data: a failed candle read (rate limit, 5xx, missing fixture) is the row's own outcome, not the report's.
 */
async function readPublication(
  swap: SwapCost["swap"],
  token: ListedToken,
  publishedAt: string,
  config: AppConfig,
  cache: ReadCache,
): Promise<PricePoint | "read_failed" | null> {
  const published = Date.parse(publishedAt) / MS_PER_SECOND;
  const gap = config.marketPriceMaxGapMinutes;
  const request = publicationCandlesRequest(
    config.coingecko.network,
    { poolAddress: swap.poolAddress, tokenAddress: token.address },
    published,
    gap,
  );
  try {
    const candles = toMinuteCandles(await getOrNull(cachedGet(cache, request, ohlcvSchema, config)));
    return firstCandleOpeningAtOrAfter(usableCandles(candles), published, gap);
  } catch (error) {
    if (error instanceof CoingeckoError) return "read_failed";
    throw error;
  }
}

async function entryOf(
  { row, traded }: Planned,
  news: NewsRead,
  config: AppConfig,
  cache: ReadCache,
): Promise<LatencyEntry> {
  const token = listed(traded);
  const symbol = token === null ? null : normalizeSymbol(token.coin.symbol);
  const found = token === null || symbol === null ? null : lookup(news.byCoin.get(symbol), token, row.swap.timestamp);
  const publication =
    token !== null && found?.item && withinNewsAge(found.item, row.swap.timestamp, config.gauge.horizonMinutes)
      ? await readPublication(row.swap, token, found.item.publishedAt, config, cache)
      : null;
  return latencyEntry({
    row,
    traded,
    news: found,
    newsNotRead: symbol === null ? undefined : news.unread.get(symbol),
    publication,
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
  const swaps = await mapLimit(planned, config.report.concurrency, (item) => entryOf(item, news, config, cache));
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
