import "server-only";
import { type AppConfig, getConfig } from "@/lib/config";
import { coingeckoGet } from "./client";
import { POOL_INCLUDE, type Pool, poolListSchema } from "./pool";
import { networkSegment } from "./path";
import type { CoingeckoRequest } from "./request";

export type TrendingDuration = "5m" | "1h" | "6h" | "24h";
export type TrendingPoolsArgs = { duration?: TrendingDuration };

export function trendingPoolsRequest(network: string, { duration }: TrendingPoolsArgs = {}): CoingeckoRequest {
  return {
    path: `/onchain/networks/${networkSegment(network)}/trending_pools`,
    query: { include: POOL_INCLUDE, duration },
  };
}

export { poolListSchema as trendingPoolsSchema };

export function trendingPools(args: TrendingPoolsArgs = {}, config: AppConfig = getConfig()): Promise<Pool[]> {
  return coingeckoGet(trendingPoolsRequest(config.coingecko.network, args), poolListSchema, config);
}
