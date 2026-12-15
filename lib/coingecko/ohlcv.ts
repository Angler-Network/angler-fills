import { z } from "zod";
import { SECONDS_PER_MINUTE } from "@/lib/shared/time";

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

/** One OHLCV request: the `limit` newest candles up to `beforeTimestamp`, a run of consecutive minutes. */
export type MinuteWindow = { beforeTimestamp: number; limit: number };

function minuteOf(timestamp: number): number {
  return Math.floor(timestamp / SECONDS_PER_MINUTE) * SECONDS_PER_MINUTE;
}

/** Minute candles from `gapMinutes` before to `gapMinutes` after the minute of `timestamp` (unix seconds). */
export function minuteWindowAround(timestamp: number, gapMinutes: number): MinuteWindow {
  return { beforeTimestamp: minuteOf(timestamp) + gapMinutes * SECONDS_PER_MINUTE, limit: 2 * gapMinutes + 1 };
}

/** The first and last minute (unix seconds) a window covers, both included. */
export function windowMinutes({ beforeTimestamp, limit }: MinuteWindow): { first: number; last: number } {
  return { first: beforeTimestamp - (limit - 1) * SECONDS_PER_MINUTE, last: beforeTimestamp };
}

/**
 * The fewest windows that cover `gapMinutes` before and after the minute of every timestamp, each of at most
 * `OHLCV_MAX_LIMIT` candles. A window asks for as many candles as it has minutes, so it covers its minutes even when
 * the pool had no trade in some of them (Coingecko sends no candle for those). One timestamp gives `minuteWindowAround`.
 * `afterMinutes` sets a different reach after each timestamp than before it.
 */
export function planMinuteWindows(
  timestamps: readonly number[],
  gapMinutes: number,
  afterMinutes = gapMinutes,
): MinuteWindow[] {
  const afterSeconds = afterMinutes * SECONDS_PER_MINUTE;
  const windowOf = (first: number, last: number): MinuteWindow => ({
    beforeTimestamp: last + afterSeconds,
    limit: (last - first) / SECONDS_PER_MINUTE + gapMinutes + afterMinutes + 1,
  });
  const windows: MinuteWindow[] = [];
  let open: { first: number; last: number } | null = null;
  for (const minute of [...new Set(timestamps.map(minuteOf))].sort((a, b) => a - b)) {
    if (open !== null && windowOf(open.first, minute).limit <= OHLCV_MAX_LIMIT) {
      open.last = minute;
      continue;
    }
    if (open !== null) windows.push(windowOf(open.first, open.last));
    open = { first: minute, last: minute };
  }
  if (open !== null) windows.push(windowOf(open.first, open.last));
  return windows;
}

/** The window of `windows` that covers the minute of `timestamp` and `gapMinutes` around it. */
export function windowCovering(windows: readonly MinuteWindow[], timestamp: number, gapMinutes: number): MinuteWindow {
  const minute = minuteOf(timestamp);
  const gap = gapMinutes * SECONDS_PER_MINUTE;
  const found = windows.find((window) => {
    const { first, last } = windowMinutes(window);
    return first <= minute - gap && minute + gap <= last;
  });
  if (found === undefined) throw new Error("No candle window was planned for this timestamp.");
  return found;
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
