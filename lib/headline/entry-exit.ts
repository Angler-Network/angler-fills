import { parseDecimal } from "@/lib/money";
import { SECONDS_PER_MINUTE } from "@/lib/report/market-price";
import type { MinuteCandle } from "@/lib/report/types";
import type { PricePoint } from "./types";

/** Candles with a price above zero, oldest first, one per minute. A candle without a price counts as missing. */
export function usableCandles(candles: readonly MinuteCandle[]): MinuteCandle[] {
  const byTime = new Map<number, MinuteCandle>();
  for (const candle of candles) {
    if (!byTime.has(candle.timestamp) && parseDecimal(candle.open).gt(0)) {
      byTime.set(candle.timestamp, candle);
    }
  }
  return [...byTime.values()].sort((a, b) => a.timestamp - b.timestamp);
}

/**
 * The first candle that opens at or after `time` (unix seconds), when it opens within `maxGapMinutes` of it.
 * `sorted` comes from `usableCandles`. A candle that opens at exactly `time` is the candle: one second later, the next.
 */
export function firstCandleOpeningAtOrAfter(
  sorted: readonly MinuteCandle[],
  time: number,
  maxGapMinutes: number,
): PricePoint | null {
  let low = 0;
  let high = sorted.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((sorted[middle] as MinuteCandle).timestamp < time) low = middle + 1;
    else high = middle;
  }
  const candle = sorted[low];
  if (candle === undefined || candle.timestamp - time > maxGapMinutes * SECONDS_PER_MINUTE) return null;
  return { candleTime: candle.timestamp, price: candle.open };
}
