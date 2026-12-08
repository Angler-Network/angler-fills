"use client";

import { pricesUrl, tradePricesSchema, type TradePrices } from "@/lib/pretrade/api";
import { type QueryState, useApiQuery } from "./use-api-query";

/** Coingecko prices for a trade. `null` means there is no quote yet, so nothing to price. */
export function useTradePrices(mints: { inputMint: string; outputMint: string } | null): QueryState<TradePrices> {
  return useApiQuery(mints === null ? null : pricesUrl(mints.inputMint, mints.outputMint), tradePricesSchema);
}
