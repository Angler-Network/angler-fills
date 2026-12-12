import { positiveDecimalText, positiveInt } from "@/lib/env-parsers";
import type { OhlcvTimeframe } from "@/lib/coingecko/ohlcv";

export const spotEnvShape = {
  CANDLE_STALE_MINUTES_1M: positiveInt,
  CANDLE_STALE_MINUTES_1H: positiveInt,
  CANDLE_STALE_MINUTES_1D: positiveInt,
  POOL_MAX_LIQUIDITY_TO_VOLUME: positiveDecimalText,
};

export type SpotSettings = {
  /** The chart is marked stale when its newest candle is older than this many minutes at the time of the read, by timeframe. */
  staleCandleMinutes: Record<OhlcvTimeframe, number>;
  /** A pool that lists more liquidity than this many times its 24 hour volume is "Liquidity not credible" and never the main pool. A decimal text. */
  maxLiquidityToVolume: string;
};

export function spotSettings(e: {
  CANDLE_STALE_MINUTES_1M: number;
  CANDLE_STALE_MINUTES_1H: number;
  CANDLE_STALE_MINUTES_1D: number;
  POOL_MAX_LIQUIDITY_TO_VOLUME: string;
}): SpotSettings {
  return {
    staleCandleMinutes: {
      minute: e.CANDLE_STALE_MINUTES_1M,
      hour: e.CANDLE_STALE_MINUTES_1H,
      day: e.CANDLE_STALE_MINUTES_1D,
    },
    maxLiquidityToVolume: e.POOL_MAX_LIQUIDITY_TO_VOLUME,
  };
}
