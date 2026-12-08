"use client";

import type { Candle, OhlcvTimeframe } from "@/lib/coingecko/ohlcv";
import { candlesResponseSchema, candlesUrl } from "@/lib/spot/api";
import { type QueryState, useApiQuery } from "./use-api-query";

/** Candles of one pool. `undefined` pool means no pool is selected yet. */
export function usePoolCandles(poolAddress: string | undefined, timeframe: OhlcvTimeframe): QueryState<Candle[]> {
  return useApiQuery(poolAddress === undefined ? null : candlesUrl(poolAddress, timeframe), candlesResponseSchema);
}
