"use client";

import { type PoolsAnswer, poolsResponseSchema, poolsUrl } from "@/lib/spot/api";
import { type QueryState, useApiQuery } from "./use-api-query";

/** The pools of a token with their liquidity and 24h volume, in Coingecko's order, and where and when they were read. */
export function useTokenPools(tokenAddress: string): QueryState<PoolsAnswer> {
  return useApiQuery(poolsUrl(tokenAddress), poolsResponseSchema);
}
