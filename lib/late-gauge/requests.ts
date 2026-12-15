import { newsRequest } from "@/lib/angler/news/news";
import type { AnglerRequest } from "@/lib/angler/request";
import { networkPoolsRequest } from "@/lib/coingecko/endpoints/network-pools";
import { poolOhlcvRequest } from "@/lib/coingecko/endpoints/pool-ohlcv";
import type { CoingeckoRequest } from "@/lib/coingecko/request";
import { trendingPoolsRequest } from "@/lib/coingecko/endpoints/trending-pools";
import { SECONDS_PER_MINUTE } from "@/lib/shared/time";

/** The pools the gauge draws its other tokens from: what is trending now and what trades most. */
const GAUGE_TRENDING_DURATION = "24h";
const GAUGE_TOP_POOLS_SORT = "h24_volume_usd_desc";

export function gaugeTrendingRequest(network: string): CoingeckoRequest {
  return trendingPoolsRequest(network, { duration: GAUGE_TRENDING_DURATION });
}

export function gaugeTopPoolsRequest(network: string): CoingeckoRequest {
  return networkPoolsRequest(network, { sort: GAUGE_TOP_POOLS_SORT });
}

/** One page, the newest items of the window: the same request for the recorder and for a demo-mode read. */
export function gaugeNewsRequest(symbol: string, window: { from: Date; to: Date }): AnglerRequest {
  return newsRequest({ coin: symbol, ...window });
}

/**
 * The minute candles of a past item: from the minute before its publication to `horizonMinutes + gapMinutes` after it,
 * priced in the token (`token` is its address, so the pool's side does not matter). The size never depends on the
 * time of the read, so one item is one request and one recorded fixture.
 */
export function gaugeCandlesRequest(
  network: string,
  pool: { poolAddress: string; tokenAddress: string },
  publishedAt: number,
  params: { horizonMinutes: number; maxGapMinutes: number },
): CoingeckoRequest {
  const minuteStart = Math.floor(publishedAt / SECONDS_PER_MINUTE) * SECONDS_PER_MINUTE;
  const reach = params.horizonMinutes + params.maxGapMinutes;
  return poolOhlcvRequest(network, {
    poolAddress: pool.poolAddress,
    timeframe: "minute",
    token: pool.tokenAddress,
    beforeTimestamp: minuteStart + reach * SECONDS_PER_MINUTE,
    limit: reach + 2,
  });
}
