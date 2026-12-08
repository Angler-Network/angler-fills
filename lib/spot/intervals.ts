import { z } from "zod";
import type { OhlcvTimeframe } from "@/lib/coingecko/ohlcv";

export type SpotInterval = { timeframe: OhlcvTimeframe; label: string };

/** The Coingecko OHLCV timeframes, one candle per unit. */
export const SPOT_INTERVALS: readonly SpotInterval[] = [
  { timeframe: "minute", label: "1m" },
  { timeframe: "hour", label: "1h" },
  { timeframe: "day", label: "1D" },
];

export const DEFAULT_TIMEFRAME: OhlcvTimeframe = "hour";

export const timeframeSchema = z.enum(["minute", "hour", "day"]) satisfies z.ZodType<OhlcvTimeframe>;
