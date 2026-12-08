"use client";

import { type PoolView, poolsResponseSchema, poolsUrl } from "@/lib/spot/api";
import { type QueryState, useApiQuery } from "./use-api-query";

/** The pools of a token with their liquidity and 24h volume, in Coingecko's order. */
export function useTokenPools(tokenAddress: string): QueryState<PoolView[]> {
  return useApiQuery(poolsUrl(tokenAddress), poolsResponseSchema);
}
