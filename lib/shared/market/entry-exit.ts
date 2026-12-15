import { parseDecimal, toDecimalString } from "@/lib/shared/money";
import type { MinuteCandle } from "@/lib/report/types";
import type { PricePoint } from "../../headline/types";
import { SECONDS_PER_MINUTE } from "@/lib/shared/time";

type PriceField = "open" | "close";
type PricedCandle<K extends PriceField> = { timestamp: number } & Record<K, string>;

/** Only the open prices a trade, so the other fields of a duplicated minute cannot make the result depend on the order. */
export type OpenCandle = PricedCandle<"open">;
/** The same for a trade priced at the close of a candle. */
export type CloseCandle = PricedCandle<"close">;

function positivePrice(candle: MinuteCandle, field: PriceField) {
  try {
    const price = parseDecimal(candle[field]);
    return price.gt(0) ? price : null;
  } catch {
    return null;
  }
}

function usable<K extends PriceField>(candles: readonly MinuteCandle[], field: K): PricedCandle<K>[] {
  const byTime = new Map<number, PricedCandle<K> | null>();
  for (const candle of candles) {
    const price = positivePrice(candle, field);
    if (price === null) continue;
    const normalised = { timestamp: candle.timestamp, [field]: toDecimalString(price) } as PricedCandle<K>;
    const seen = byTime.get(candle.timestamp);
    if (seen === undefined) byTime.set(candle.timestamp, normalised);
    else if (seen !== null && seen[field] !== normalised[field]) byTime.set(candle.timestamp, null);
  }
  return [...byTime.values()]
    .filter((candle): candle is PricedCandle<K> => candle !== null)
    .sort((a, b) => a.timestamp - b.timestamp);
}

/**
 * Candles with an open above zero, oldest first, one per minute, the same whatever the input order. A candle whose open
 * is not a decimal or not above zero is missing. A minute seen twice counts once when the opens are equal and is
 * missing when they differ: the engine cannot tell which one is right. The open is kept in plain notation.
 */
export function usableCandles(candles: readonly MinuteCandle[]): OpenCandle[] {
  return usable(candles, "open");
}

/**
 * `usableCandles` on the close. The backtest prices a trade at a close: Coingecko opens a candle at the close of the
 * previous candle, so an open can be a price from before the news, while a close traded inside the candle's minute, and
 * that minute starts at or after the time the app knew the news.
 */
export function usableCloses(candles: readonly MinuteCandle[]): CloseCandle[] {
  return usable(candles, "close");
}

function firstAtOrAfter<T extends { timestamp: number }>(
  sorted: readonly T[],
  time: number,
  maxGapMinutes: number,
  priceOf: (candle: T) => string,
): PricePoint | null {
  let low = 0;
  let high = sorted.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((sorted[middle] as T).timestamp < time) low = middle + 1;
    else high = middle;
  }
  const candle = sorted[low];
  if (candle === undefined || candle.timestamp - time > maxGapMinutes * SECONDS_PER_MINUTE) return null;
  return { candleTime: candle.timestamp, price: priceOf(candle) };
}

/**
 * The open of the first candle that opens at or after `time` (unix seconds), when it opens within `maxGapMinutes` of it.
 * `sorted` comes from `usableCandles`. A candle that opens at exactly `time` is the candle: one second later, the next.
 */
export function firstCandleOpeningAtOrAfter(
  sorted: readonly OpenCandle[],
  time: number,
  maxGapMinutes: number,
): PricePoint | null {
  return firstAtOrAfter(sorted, time, maxGapMinutes, (candle) => candle.open);
}

/** The same on the close of the candle: `sorted` comes from `usableCloses`. */
export function firstCloseOpeningAtOrAfter(
  sorted: readonly CloseCandle[],
  time: number,
  maxGapMinutes: number,
): PricePoint | null {
  return firstAtOrAfter(sorted, time, maxGapMinutes, (candle) => candle.close);
}
