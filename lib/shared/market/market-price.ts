import type { MinuteCandle } from "@/lib/shared/market/candle";
import { parseDecimal } from "../money";
import { SECONDS_PER_MINUTE } from "@/lib/shared/time";

type MarketPriceRule = "prev_close" | "own_open" | "nearest";

export type MarketPrice = {
  price: string;
  rule: MarketPriceRule;
  /** Unix seconds of the candle the price was read from. */
  candleTimestamp: number;
  /**
   * Seconds from the end of the last candle before the swap's minute to the swap's minute: how long the pool had no
   * trade before the swap. Coingecko opens a candle at the close of the one before it, even across a gap, so a price
   * read from an open can be that old. Null when no candle before the swap is in the candles given.
   */
  ageSeconds: number | null;
  /** The low and the high of the candle the price was read from: the range its minute traded in. */
  low?: string;
  high?: string;
};

type CandlePrice = Omit<MarketPrice, "ageSeconds">;

export function minuteStart(timestamp: number): number {
  return Math.floor(timestamp / SECONDS_PER_MINUTE) * SECONDS_PER_MINUTE;
}

function priceFrom(
  candle: MinuteCandle | undefined,
  field: "open" | "close",
  rule: MarketPriceRule,
): CandlePrice | null {
  if (candle === undefined || !parseDecimal(candle[field]).gt(0)) {
    return null;
  }
  return { price: candle[field], rule, candleTimestamp: candle.timestamp, low: candle.low, high: candle.high };
}

/** The candles of one array, read once: the first candle of each minute, and every minute in order of time. */
type CandleIndex = {
  length: number;
  byTimestamp: Map<number, MinuteCandle>;
  /** The keys of `byTimestamp`, ascending, each with its place in the array's order. */
  sorted: { timestamp: number; order: number }[];
};

// One index per candle array. A backtest asks for a price at every moment of every trade on the same candles: building
// the map on each call made that trades x moments x candles, which held the server's CPU for minutes.
const indexes = new WeakMap<readonly MinuteCandle[], CandleIndex>();

function indexOf(candles: readonly MinuteCandle[]): CandleIndex {
  const kept = indexes.get(candles);
  if (kept !== undefined && kept.length === candles.length) return kept;
  const byTimestamp = new Map<number, MinuteCandle>();
  for (const candle of candles) {
    if (!byTimestamp.has(candle.timestamp)) byTimestamp.set(candle.timestamp, candle);
  }
  const sorted = [...byTimestamp.keys()]
    .map((timestamp, order) => ({ timestamp, order }))
    .sort((a, b) => a.timestamp - b.timestamp);
  const index = { length: candles.length, byTimestamp, sorted };
  indexes.set(candles, index);
  return index;
}

/** The place of the first minute at or after `timestamp` in `sorted`. */
function firstAtOrAfter(sorted: CandleIndex["sorted"], timestamp: number): number {
  let low = 0;
  let high = sorted.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if ((sorted[middle]?.timestamp ?? Infinity) < timestamp) low = middle + 1;
    else high = middle;
  }
  return low;
}

// A candle before the swap minute gives its close, which belongs to the candle's end (start + 60 s).
// A candle after it gives its open, which belongs to its start. Distance runs from the swap's minute to that time.
// At equal distance the earlier candle wins; between candles of the same side, the first in the array's order.
function nearestPrice(index: CandleIndex, swapMinute: number, maxGapSeconds: number): CandlePrice | null {
  const { sorted, byTimestamp } = index;
  // Only a candle that starts in this span can be within the gap, on either side of the swap's minute.
  const from = firstAtOrAfter(sorted, swapMinute - SECONDS_PER_MINUTE - maxGapSeconds);
  const to = firstAtOrAfter(sorted, swapMinute + maxGapSeconds + 1);
  const inSpan = sorted.slice(from, to).sort((a, b) => a.order - b.order);
  let best: { price: CandlePrice; distance: number; before: boolean } | null = null;
  for (const { timestamp } of inSpan) {
    const candle = byTimestamp.get(timestamp);
    if (candle === undefined) continue;
    const before = candle.timestamp < swapMinute;
    const priceTime = before ? candle.timestamp + SECONDS_PER_MINUTE : candle.timestamp;
    const distance = Math.abs(priceTime - swapMinute);
    if (distance > maxGapSeconds) {
      continue;
    }
    const price = priceFrom(candle, before ? "close" : "open", "nearest");
    if (price === null) {
      continue;
    }
    if (best === null || distance < best.distance || (distance === best.distance && before && !best.before)) {
      best = { price, distance, before };
    }
  }
  return best?.price ?? null;
}

function priceAgeSeconds(index: CandleIndex, swapMinute: number): number | null {
  const last = index.sorted[firstAtOrAfter(index.sorted, swapMinute) - 1];
  return last === undefined ? null : swapMinute - (last.timestamp + SECONDS_PER_MINUTE);
}

/**
 * Benchmark price of a token at a swap's time, from that pool's minute candles. In order:
 * 1. prev_close: close of the last full minute before the swap's minute (the swap's own minute contains the swap).
 * 2. own_open: open of the swap's own minute.
 * 3. nearest: the candle whose price is nearest to the swap's minute, within `maxGapMinutes`.
 * Otherwise null: the swap has no market price. A candle price that is not above zero counts as missing.
 * The candles are indexed once per array: do not change an array after its first price was read.
 */
export function marketPrice(
  candles: readonly MinuteCandle[],
  swapTimestamp: number,
  maxGapMinutes: number,
): MarketPrice | null {
  const swapMinute = minuteStart(swapTimestamp);
  const index = indexOf(candles);
  const price =
    priceFrom(index.byTimestamp.get(swapMinute - SECONDS_PER_MINUTE), "close", "prev_close") ??
    priceFrom(index.byTimestamp.get(swapMinute), "open", "own_open") ??
    nearestPrice(index, swapMinute, maxGapMinutes * SECONDS_PER_MINUTE);
  return price === null ? null : { ...price, ageSeconds: priceAgeSeconds(index, swapMinute) };
}
