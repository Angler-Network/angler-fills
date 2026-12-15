"use client";

import type { OhlcvTimeframe } from "@/lib/coingecko/ohlcv";
import { type CandlesAnswer, candlesResponseSchema, candlesUrl, type TokenSide } from "@/lib/spot/api";
import type { QueryState } from "../use-api-query";
import { useLiveQuery } from "../use-live-query";

type PoolCandlesArgs = {
  /** `undefined` means no pool is selected yet. */
  poolAddress: string | undefined;
  timeframe: OhlcvTimeframe;
  /** The side of the pool whose USD price the candles show: the screen token's side. */
  side: TokenSide;
};

export function usePoolCandles({ poolAddress, timeframe, side }: PoolCandlesArgs): QueryState<CandlesAnswer> {
  return useLiveQuery(
    poolAddress === undefined ? null : candlesUrl(poolAddress, timeframe, side),
    candlesResponseSchema,
  );
}
