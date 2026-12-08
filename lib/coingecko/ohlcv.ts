import { z } from "zod";

export type OhlcvTimeframe = "minute" | "hour" | "day";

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

const SECONDS_PER_MINUTE = 60;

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
    // The API sends newest first. String(number) is the shortest text that parses back to the same double.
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
