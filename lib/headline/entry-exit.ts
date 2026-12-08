import { parseDecimal, toDecimalString } from "@/lib/money";
import { SECONDS_PER_MINUTE } from "@/lib/report/market-price";
import type { MinuteCandle } from "@/lib/report/types";
import type { PricePoint } from "./types";

/** Only the open prices a trade, so the other fields of a duplicated minute cannot make the result depend on the order. */
export type OpenCandle = Pick<MinuteCandle, "timestamp" | "open">;

function openPrice(candle: MinuteCandle) {
  try {
    const price = parseDecimal(candle.open);
    return price.gt(0) ? price : null;
  } catch {
    return null;
  }
}

/**
 * Candles with an open above zero, oldest first, one per minute, the same whatever the input order. A candle whose open
 * is not a decimal or not above zero is missing. A minute seen twice counts once when the opens are equal and is
 * missing when they differ: the engine cannot tell which one is right. The open is kept in plain notation.
 */
export function usableCandles(candles: readonly MinuteCandle[]): OpenCandle[] {
  const byTime = new Map<number, OpenCandle | null>();
  for (const candle of candles) {
    const price = openPrice(candle);
    if (price === null) continue;
    const normalised = { timestamp: candle.timestamp, open: toDecimalString(price) };
    const seen = byTime.get(candle.timestamp);
    if (seen === undefined) byTime.set(candle.timestamp, normalised);
    else if (seen !== null && seen.open !== normalised.open) byTime.set(candle.timestamp, null);
  }
  return [...byTime.values()]
    .filter((candle): candle is OpenCandle => candle !== null)
    .sort((a, b) => a.timestamp - b.timestamp);
}

/**
 * The first candle that opens at or after `time` (unix seconds), when it opens within `maxGapMinutes` of it.
 * `sorted` comes from `usableCandles`. A candle that opens at exactly `time` is the candle: one second later, the next.
 */
export function firstCandleOpeningAtOrAfter(
  sorted: readonly OpenCandle[],
  time: number,
  maxGapMinutes: number,
): PricePoint | null {
  let low = 0;
  let high = sorted.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((sorted[middle] as OpenCandle).timestamp < time) low = middle + 1;
    else high = middle;
  }
  const candle = sorted[low];
  if (candle === undefined || candle.timestamp - time > maxGapMinutes * SECONDS_PER_MINUTE) return null;
  return { candleTime: candle.timestamp, price: candle.open };
}
