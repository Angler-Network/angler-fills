"use client";

import { type MainPool, mainPoolSchema, poolUrl } from "@/lib/pretrade/api";
import type { QueryState } from "../use-api-query";
import { useLiveQuery } from "../use-live-query";

/** The main pool of a token and its Coingecko liquidity. */
export function useMainPool(tokenMint: string): QueryState<MainPool> {
  return useLiveQuery(poolUrl(tokenMint), mainPoolSchema);
}
