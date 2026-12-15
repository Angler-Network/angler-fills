"use client";

import { type PoolsAnswer, poolsResponseSchema, poolsUrl } from "@/lib/spot/api";
import type { QueryState } from "../use-api-query";
import { useLiveQuery } from "../use-live-query";

/** The pools of a token with their liquidity and 24h volume, in Coingecko's order, and where and when they were read. */
export function useTokenPools(tokenAddress: string): QueryState<PoolsAnswer> {
  return useLiveQuery(poolsUrl(tokenAddress), poolsResponseSchema);
}
