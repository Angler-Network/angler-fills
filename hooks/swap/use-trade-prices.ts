"use client";

import { pricesUrl, tradePricesSchema, type TradePrices } from "@/lib/pretrade/api";
import type { QueryState } from "../use-api-query";
import { useLiveQuery } from "../use-live-query";

/** Coingecko prices for the two tokens of a trade, and for SOL. */
export function useTradePrices(mints: { inputMint: string; outputMint: string }): QueryState<TradePrices> {
  return useLiveQuery(pricesUrl(mints.inputMint, mints.outputMint), tradePricesSchema);
}
