import "server-only";
import { type AppConfig, getConfig } from "@/lib/config";
import { coingeckoGet } from "./client";
import { POOL_INCLUDE, type Pool, poolSchema } from "./pool";
import type { CoingeckoRequest } from "./request";

export function poolRequest(network: string, poolAddress: string): CoingeckoRequest {
  return { path: `/onchain/networks/${network}/pools/${poolAddress}`, query: { include: POOL_INCLUDE } };
}

export { poolSchema };

/** One pool with its current liquidity (`reserveInUsd`). */
export function getPool(poolAddress: string, config: AppConfig = getConfig()): Promise<Pool> {
  return coingeckoGet(poolRequest(config.coingecko.network, poolAddress), poolSchema, config);
}
