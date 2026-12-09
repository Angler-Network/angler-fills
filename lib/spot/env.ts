import { positiveInt } from "@/lib/env-parsers";
import type { OhlcvTimeframe } from "@/lib/coingecko/ohlcv";

export const spotEnvShape = {
  CANDLE_STALE_MINUTES_1M: positiveInt,
  CANDLE_STALE_MINUTES_1H: positiveInt,
  CANDLE_STALE_MINUTES_1D: positiveInt,
};

export type SpotSettings = {
  /** The chart is marked stale when its newest candle is older than this many minutes at the time of the read, by timeframe. */
  staleCandleMinutes: Record<OhlcvTimeframe, number>;
};

export function spotSettings(e: {
  CANDLE_STALE_MINUTES_1M: number;
  CANDLE_STALE_MINUTES_1H: number;
  CANDLE_STALE_MINUTES_1D: number;
}): SpotSettings {
  return {
    staleCandleMinutes: {
      minute: e.CANDLE_STALE_MINUTES_1M,
      hour: e.CANDLE_STALE_MINUTES_1H,
      day: e.CANDLE_STALE_MINUTES_1D,
    },
  };
}
