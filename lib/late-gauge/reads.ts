import "server-only";
import { anglerGet } from "@/lib/angler/client";
import { type NewsItem, newsPageSchema } from "@/lib/angler/news/news";
import { coingeckoGet } from "@/lib/coingecko/client";
import { CoingeckoError } from "@/lib/coingecko/errors";
import { type Ohlcv, ohlcvSchema } from "@/lib/coingecko/endpoints/ohlcv";
import { type Pool, poolListSchema } from "@/lib/coingecko/endpoints/pool";
import type { CoingeckoRequest } from "@/lib/coingecko/request";
import { tokenPools } from "@/lib/coingecko/endpoints/token-pools";
import type { AppConfig } from "@/lib/config/config";
import { getOrNull } from "@/lib/coingecko/get-or-null";
import { gaugeNewsRequest, gaugeTopPoolsRequest, gaugeTrendingRequest } from "./requests";

export type NewsWindow = { from: Date; to: Date };

/**
 * Every read one gauge computation makes. The server reads Coingecko and Angler (fixtures in demo mode) and the recorder
 * reads the same requests and saves them, so both run the same computation on the same requests.
 */
export type GaugeReads = {
  tokenPools(token: string): Promise<Pool[]>;
  trendingPools(): Promise<Pool[]>;
  topPools(): Promise<Pool[]>;
  /** The newest page of the window for one symbol. */
  news(symbol: string, window: NewsWindow): Promise<NewsItem[]>;
  /** Null when Coingecko has no such series. */
  candles(request: CoingeckoRequest): Promise<Ohlcv | null>;
};

/**
 * A 404 and, in demo mode, a candle series that was never recorded both mean "no candles": the recorder cannot save a
 * 404, so a demo-mode read of one finds no file. Any other failure stops the computation.
 */
async function candlesOrNull(read: Promise<Ohlcv>): Promise<Ohlcv | null> {
  try {
    return await getOrNull(read);
  } catch (error) {
    if (error instanceof CoingeckoError && error.kind === "fixture") return null;
    throw error;
  }
}

export function liveReads(config: AppConfig): GaugeReads {
  const network = config.coingecko.network;
  return {
    tokenPools: (token) => tokenPools({ tokenAddress: token }, config),
    trendingPools: () => coingeckoGet(gaugeTrendingRequest(network), poolListSchema, config),
    topPools: () => coingeckoGet(gaugeTopPoolsRequest(network), poolListSchema, config),
    news: async (symbol, window) => (await anglerGet(gaugeNewsRequest(symbol, window), newsPageSchema, config)).items,
    candles: (request) => candlesOrNull(coingeckoGet(request, ohlcvSchema, config)),
  };
}
