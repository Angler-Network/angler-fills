import { parseDecimal } from "../money";
import type { MinuteCandle } from "./types";
import { SECONDS_PER_MINUTE } from "@/lib/time";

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
  return { price: candle[field], rule, candleTimestamp: candle.timestamp };
}

// A candle before the swap minute gives its close, which belongs to the candle's end (start + 60 s).
// A candle after it gives its open, which belongs to its start. Distance runs from the swap's minute to that time.
// At equal distance the earlier candle wins.
function nearestPrice(candles: Iterable<MinuteCandle>, swapMinute: number, maxGapSeconds: number): CandlePrice | null {
  let best: { price: CandlePrice; distance: number; before: boolean } | null = null;
  for (const candle of candles) {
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

function priceAgeSeconds(timestamps: Iterable<number>, swapMinute: number): number | null {
  let last: number | null = null;
  for (const timestamp of timestamps) {
    if (timestamp < swapMinute && (last === null || timestamp > last)) {
      last = timestamp;
    }
  }
  return last === null ? null : swapMinute - (last + SECONDS_PER_MINUTE);
}

/**
 * Benchmark price of a token at a swap's time, from that pool's minute candles. In order:
 * 1. prev_close: close of the last full minute before the swap's minute (the swap's own minute contains the swap).
 * 2. own_open: open of the swap's own minute.
 * 3. nearest: the candle whose price is nearest to the swap's minute, within `maxGapMinutes`.
 * Otherwise null: the swap has no market price. A candle price that is not above zero counts as missing.
 */
export function marketPrice(
  candles: readonly MinuteCandle[],
  swapTimestamp: number,
  maxGapMinutes: number,
): MarketPrice | null {
  const swapMinute = minuteStart(swapTimestamp);
  const byTimestamp = new Map<number, MinuteCandle>();
  for (const candle of candles) {
    if (!byTimestamp.has(candle.timestamp)) {
      byTimestamp.set(candle.timestamp, candle);
    }
  }
  const price =
    priceFrom(byTimestamp.get(swapMinute - SECONDS_PER_MINUTE), "close", "prev_close") ??
    priceFrom(byTimestamp.get(swapMinute), "open", "own_open") ??
    nearestPrice(byTimestamp.values(), swapMinute, maxGapMinutes * SECONDS_PER_MINUTE);
  return price === null ? null : { ...price, ageSeconds: priceAgeSeconds(byTimestamp.keys(), swapMinute) };
}
