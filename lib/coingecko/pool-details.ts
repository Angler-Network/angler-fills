import "server-only";
import { type AppConfig, getConfig } from "@/lib/config";
import { coingeckoGet } from "./client";
import { POOL_INCLUDE, type Pool, poolSchema } from "./pool";
import { addressSegment, networkSegment } from "./path";
import type { CoingeckoRequest } from "./request";

export function poolRequest(network: string, poolAddress: string): CoingeckoRequest {
  const pool = addressSegment(poolAddress, "/onchain/networks/{network}/pools/{pool}");
  return { path: `/onchain/networks/${networkSegment(network)}/pools/${pool}`, query: { include: POOL_INCLUDE } };
}

export { poolSchema };

/** One pool with its current liquidity (`reserveInUsd`). */
export function getPool(poolAddress: string, config: AppConfig = getConfig()): Promise<Pool> {
  return coingeckoGet(poolRequest(config.coingecko.network, poolAddress), poolSchema, config);
}
