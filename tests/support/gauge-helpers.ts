import type { NewsItem } from "@/lib/angler/news/news";
import type { Pool, PoolToken } from "@/lib/coingecko/endpoints/pool";
import type { OpenCandle } from "@/lib/shared/market/entry-exit";
import type { GaugeParams, SampleItem } from "@/lib/late-gauge/types";

export const PARAMS: GaugeParams = {
  horizonMinutes: 60,
  minMoveBps: "100",
  importanceBand: 10,
  liquidityBand: "5",
  minSample: 3,
  maxGapMinutes: 15,
};

/** Unix seconds of the 2026-12-01 00:00 UTC plus `minutes`. */
const T0 = Date.UTC(2026, 11, 1) / 1000;
export const at = (minutes: number): number => T0 + minutes * 60;

export function candle(minutes: number, open: string): OpenCandle {
  return { timestamp: at(minutes), open };
}

export function sampleItem(overrides: Partial<SampleItem> = {}): SampleItem {
  return {
    newsId: 1,
    mint: "mint-AAA",
    symbol: "AAA",
    ingestedAt: at(1),
    publishedAt: at(0),
    p0: "100",
    pH: "110",
    candles: [candle(0, "100"), candle(10, "104"), candle(30, "108"), candle(60, "110")],
    ...overrides,
  };
}

export function news(id: number, overrides: Partial<NewsItem> = {}): NewsItem {
  const item: NewsItem = {
    id,
    sourceId: undefined,
    title: `item ${id}`,
    url: undefined,
    importanceScore: 50,
    coins: ["AAA"],
    coinEntities: [{ name: "Aaa Coin", symbol: "AAA", canonicalId: "AAA", confidence: 1 }],
    equityEntities: [],
    summary: undefined,
    publishedAt: new Date(at(0) * 1000).toISOString(),
    ingestedAt: new Date(at(1) * 1000).toISOString(),
    late: false,
    ...overrides,
  };
  // The title names its coins: only a headline that names a token counts for it.
  return overrides.title === undefined
    ? { ...item, title: `${item.coinEntities.map((entity) => entity.name).join(", ")} item ${id}` }
    : item;
}

export function token(address: string, overrides: Partial<PoolToken> = {}): PoolToken {
  return {
    address,
    symbol: address.toUpperCase(),
    name: `${address} coin`,
    decimals: 6,
    coingeckoCoinId: address,
    ...overrides,
  };
}

export function pool(base: PoolToken, reserveInUsd: string | null, address = `pool-${base.address}`): Pool {
  return {
    address,
    name: `${base.symbol} / USDC`,
    dex: undefined,
    baseToken: base,
    quoteToken: token("usdc"),
    baseTokenPriceUsd: null,
    quoteTokenPriceUsd: null,
    reserveInUsd,
    volumeH24Usd: null,
    transactionsH24: null,
    createdAt: null,
  };
}
