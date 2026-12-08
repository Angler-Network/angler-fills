import "server-only";
import { type AppConfig, getConfig } from "@/lib/config";
import { coingeckoGet } from "./client";
import { POOL_INCLUDE, type Pool, poolListSchema } from "./pool";
import type { CoingeckoRequest } from "./request";

export type PoolsSort = "h24_volume_usd_liquidity_desc" | "h24_tx_count_desc" | "h24_volume_usd_desc";
export type TokenPoolsArgs = { tokenAddress: string; sort?: PoolsSort; page?: number };

export function tokenPoolsRequest(network: string, { tokenAddress, sort, page }: TokenPoolsArgs): CoingeckoRequest {
  return {
    path: `/onchain/networks/${network}/tokens/${tokenAddress}/pools`,
    query: { include: POOL_INCLUDE, sort, page },
  };
}

export { poolListSchema as tokenPoolsSchema };

export function tokenPools(args: TokenPoolsArgs, config: AppConfig = getConfig()): Promise<Pool[]> {
  return coingeckoGet(tokenPoolsRequest(config.coingecko.network, args), poolListSchema, config);
}
