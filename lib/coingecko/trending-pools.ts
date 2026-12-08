import "server-only";
import { POOL_INCLUDE, poolListSchema } from "./pool";
import { networkSegment } from "./path";
import type { CoingeckoRequest } from "./request";

export type TrendingDuration = "5m" | "1h" | "6h" | "24h";
export type TrendingPoolsArgs = { duration?: TrendingDuration; page?: number };

export function trendingPoolsRequest(network: string, { duration, page }: TrendingPoolsArgs = {}): CoingeckoRequest {
  return {
    path: `/onchain/networks/${networkSegment(network)}/trending_pools`,
    query: { include: POOL_INCLUDE, duration, page },
  };
}

export { poolListSchema as trendingPoolsSchema };
