"use client";

import { type MainPool, mainPoolSchema, poolUrl } from "@/lib/pretrade/api";
import { type QueryState, useApiQuery } from "./use-api-query";

/** The main pool of a token and its Coingecko liquidity. */
export function useMainPool(tokenMint: string): QueryState<MainPool> {
  return useApiQuery(poolUrl(tokenMint), mainPoolSchema);
}
