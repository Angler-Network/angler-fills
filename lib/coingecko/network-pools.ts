import "server-only";
import { type AppConfig, getConfig } from "@/lib/config";
import { coingeckoGet } from "./client";
import { POOL_INCLUDE, type Pool, poolListSchema } from "./pool";
import { networkSegment } from "./path";
import type { CoingeckoRequest } from "./request";

export type NetworkPoolsSort = "h24_tx_count_desc" | "h24_volume_usd_desc";
export type NetworkPoolsArgs = { sort?: NetworkPoolsSort; page?: number };

export function networkPoolsRequest(network: string, { sort, page }: NetworkPoolsArgs = {}): CoingeckoRequest {
  return { path: `/onchain/networks/${networkSegment(network)}/pools`, query: { include: POOL_INCLUDE, sort, page } };
}

export { poolListSchema as networkPoolsSchema };

export function networkPools(args: NetworkPoolsArgs = {}, config: AppConfig = getConfig()): Promise<Pool[]> {
  return coingeckoGet(networkPoolsRequest(config.coingecko.network, args), poolListSchema, config);
}
