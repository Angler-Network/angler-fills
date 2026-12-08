"use client";

import { type MainPool, mainPoolSchema, poolUrl } from "@/lib/pretrade/api";
import { type QueryState, useApiQuery } from "./use-api-query";

/** The main pool of a token and its Coingecko liquidity. `null` means nothing to ask yet. */
export function useMainPool(tokenMint: string | null): QueryState<MainPool> {
  return useApiQuery(tokenMint === null ? null : poolUrl(tokenMint), mainPoolSchema);
}
