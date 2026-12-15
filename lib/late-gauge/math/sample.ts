import type { NewsItem } from "@/lib/angler/news/news";
import { newsForToken } from "@/lib/angler/news/token-match";
import type { Pool, PoolToken } from "@/lib/coingecko/endpoints/pool";
import type { AppConfig } from "@/lib/config/config";
import { usableCandles } from "@/lib/shared/market/entry-exit";
import { mapLimit } from "@/lib/shared/async/map-limit";
import type { GaugeReads, NewsWindow } from "../reads";
import { gaugeCandlesRequest } from "../requests";
import { pastMove } from "./share";
import { type Candidate, pastItems, pickCandidates, seconds, withinCandleBudget } from "./select";
import type { GaugeParams, SampleItem } from "../types";

/** The past items one computation priced, and how many candle calls it made. */
export type Sample = { items: SampleItem[]; candleCalls: number };

export type SampleInput = {
  /** The card's token and the pool its liquidity comes from. */
  own: { token: PoolToken; poolAddress: string; liquidityUsd: string };
  /** The news of the card's token, already matched to it. */
  ownNews: readonly NewsItem[];
  /** The newest news of the card's token: its importance sets the band, and it is not part of the sample. */
  newest: NewsItem;
  now: Date;
  window: NewsWindow;
};

type Reading = { token: PoolToken; poolAddress: string; item: NewsItem };

/** The gauge's settings with the report's candle gap, the one set of numbers the math reads. */
export function gaugeParams(config: AppConfig): GaugeParams {
  return { ...config.gauge, maxGapMinutes: config.marketPriceMaxGapMinutes };
}

async function itemsOf(
  entry: Candidate | SampleInput["own"],
  input: SampleInput,
  reads: GaugeReads,
  config: AppConfig,
): Promise<Reading[]> {
  const isOwn = entry === input.own;
  const news = isOwn ? input.ownNews : newsForToken(await reads.news(entry.token.symbol, input.window), entry.token);
  return pastItems(news, input.newest, input.now, config.gauge, config.gauge.maxItemsPerToken).map((item) => ({
    token: entry.token,
    poolAddress: entry.poolAddress,
    item,
  }));
}

/** An article that names two tokens of the sample is one event: it stays with the first token that has it. */
function onceById(groups: readonly (readonly Reading[])[]): Reading[][] {
  const seen = new Set<number>();
  return groups.map((group) =>
    group.filter((reading) => {
      if (seen.has(reading.item.id)) return false;
      seen.add(reading.item.id);
      return true;
    }),
  );
}

async function priceItem(reading: Reading, reads: GaugeReads, config: AppConfig): Promise<SampleItem | null> {
  const params = gaugeParams(config);
  const publishedAt = seconds(reading.item.publishedAt);
  const request = gaugeCandlesRequest(
    config.coingecko.network,
    { poolAddress: reading.poolAddress, tokenAddress: reading.token.address },
    publishedAt,
    params,
  );
  const ohlcv = await reads.candles(request);
  if (ohlcv === null) return null;
  const candles = usableCandles(
    ohlcv.candles.map((c) => ({ timestamp: c.time, open: c.open, high: c.high, low: c.low, close: c.close })),
  );
  const move = pastMove(candles, publishedAt, params);
  if (move.status !== "priced") return null;
  return {
    ...move.item,
    newsId: reading.item.id,
    mint: reading.token.address,
    symbol: reading.token.symbol,
    ingestedAt: seconds(reading.item.ingestedAt),
  };
}

/**
 * Reads the past news of the card's token and of the tokens of similar liquidity, then the minute candles of each item
 * (at most `maxCandleCalls`), and keeps the items that moved. Calls: 2 pool lists, at most `maxTokens - 1` news pages
 * and `maxCandleCalls` candle windows, in `report.concurrency` at a time.
 */
export async function buildSample(input: SampleInput, reads: GaugeReads, config: AppConfig): Promise<Sample> {
  const params = gaugeParams(config);
  const [trending, top] = await Promise.all([reads.trendingPools(), reads.topPools()]);
  const pools: Pool[] = [...trending, ...top];
  const candidates = pickCandidates(
    pools,
    { address: input.own.token.address, liquidityUsd: input.own.liquidityUsd },
    config.quoteAssetAddresses,
    params,
    config.gauge.maxTokens - 1,
  );
  const concurrency = config.report.concurrency;
  const groups = await mapLimit([input.own, ...candidates], concurrency, (entry) =>
    itemsOf(entry, input, reads, config),
  );
  const chosen = withinCandleBudget(onceById(groups), config.gauge.maxCandleCalls);
  const priced = await mapLimit(chosen, concurrency, (reading) => priceItem(reading, reads, config));
  return { items: priced.filter((item): item is SampleItem => item !== null), candleCalls: chosen.length };
}
