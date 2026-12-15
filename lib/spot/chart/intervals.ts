import { z } from "zod";
import { OHLCV_TIMEFRAMES, type OhlcvTimeframe } from "@/lib/coingecko/endpoints/ohlcv";

export type SpotInterval = { timeframe: OhlcvTimeframe; label: string };

const INTERVAL_LABELS: Record<OhlcvTimeframe, string> = { minute: "1m", hour: "1h", day: "1D" };

/** One button per Coingecko OHLCV timeframe, one candle per unit. */
export const SPOT_INTERVALS: readonly SpotInterval[] = OHLCV_TIMEFRAMES.map((timeframe) => ({
  timeframe,
  label: INTERVAL_LABELS[timeframe],
}));

export const DEFAULT_TIMEFRAME: OhlcvTimeframe = "hour";

export const timeframeSchema = z.enum(OHLCV_TIMEFRAMES);
