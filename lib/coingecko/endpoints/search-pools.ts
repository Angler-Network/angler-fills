import "server-only";
import { type AppConfig, getConfig } from "@/lib/config/config";
import { coingeckoGet } from "../client";
import { POOL_INCLUDE, type Pool, poolListSchema } from "./pool";
import type { CoingeckoRequest } from "../request";

export type SearchPoolsArgs = { query: string; page?: number };

export function searchPoolsRequest(network: string, { query, page }: SearchPoolsArgs): CoingeckoRequest {
  return { path: "/onchain/search/pools", query: { query, network, include: POOL_INCLUDE, page } };
}

export { poolListSchema as searchPoolsSchema };

export function searchPools(args: SearchPoolsArgs, config: AppConfig = getConfig()): Promise<Pool[]> {
  return coingeckoGet(searchPoolsRequest(config.coingecko.network, args), poolListSchema, config);
}
