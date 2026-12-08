import { z } from "zod";
import { SECONDS_PER_MINUTE } from "@/lib/time";

/** Documented maximum of `limit`: https://docs.coingecko.com/reference/pool-ohlcv-contract-address */
export const OHLCV_MAX_LIMIT = 1000;

/** Largest gap for which a window of `2 x gap + 1` minute candles fits in one OHLCV call. */
export const MAX_WINDOW_GAP_MINUTES = Math.floor((OHLCV_MAX_LIMIT - 1) / 2);

/** The documented OHLCV timeframes. The type, the zod enum and the chart buttons all derive from this one tuple. */
export const OHLCV_TIMEFRAMES = ["minute", "hour", "day"] as const;

export type OhlcvTimeframe = (typeof OHLCV_TIMEFRAMES)[number];

export type Candle = {
  /** Unix seconds of the candle start. */
  time: number;
  open: string;
  high: string;
  low: string;
  close: string;
  volume: string;
};

export type Ohlcv = { candles: Candle[] };

/** Minute candles from `gapMinutes` before to `gapMinutes` after the minute of `timestamp` (unix seconds). */
export function minuteWindowAround(timestamp: number, gapMinutes: number): { beforeTimestamp: number; limit: number } {
  const minuteStart = Math.floor(timestamp / SECONDS_PER_MINUTE) * SECONDS_PER_MINUTE;
  return { beforeTimestamp: minuteStart + gapMinutes * SECONDS_PER_MINUTE, limit: 2 * gapMinutes + 1 };
}

const candleRow = z.tuple([z.number().int(), z.number(), z.number(), z.number(), z.number(), z.number()]);

/** Pool and token OHLCV endpoints answer with the same shape. */
export const ohlcvSchema = z
  .object({ data: z.object({ attributes: z.object({ ohlcv_list: z.array(candleRow) }) }) })
  .transform((body): Ohlcv => ({
    // OHLCV values are JSON numbers, so JSON.parse has already rounded them to a double. String(number) is the
    // shortest text that parses back to that double, and may use the 1e-7 form for tiny prices (decimal.js reads it).
    // The API sends newest first.
    candles: body.data.attributes.ohlcv_list
      .map(([time, open, high, low, close, volume]) => ({
        time,
        open: String(open),
        high: String(high),
        low: String(low),
        close: String(close),
        volume: String(volume),
      }))
      .sort((a, b) => a.time - b.time),
  }));
