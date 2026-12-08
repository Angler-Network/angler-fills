import { parseDecimal } from "../money";
import type { MinuteCandle } from "./types";

export const SECONDS_PER_MINUTE = 60;

export type MarketPriceRule = "prev_close" | "own_open" | "nearest";

export type MarketPrice = {
  price: string;
  rule: MarketPriceRule;
  /** Unix seconds of the candle the price was read from. */
  candleTimestamp: number;
};

export function minuteStart(timestamp: number): number {
  return Math.floor(timestamp / SECONDS_PER_MINUTE) * SECONDS_PER_MINUTE;
}

function priceFrom(
  candle: MinuteCandle | undefined,
  field: "open" | "close",
  rule: MarketPriceRule,
): MarketPrice | null {
  if (candle === undefined || !parseDecimal(candle[field]).gt(0)) {
    return null;
  }
  return { price: candle[field], rule, candleTimestamp: candle.timestamp };
}

// A candle before the swap minute gives its close (the price at its end, already known when the swap ran).
// A candle after it gives its open. At equal distance the earlier candle wins.
function nearestPrice(candles: readonly MinuteCandle[], swapMinute: number, maxGapSeconds: number): MarketPrice | null {
  let best: { price: MarketPrice; distance: number; before: boolean } | null = null;
  for (const candle of candles) {
    const distance = Math.abs(candle.timestamp - swapMinute);
    if (distance === 0 || distance > maxGapSeconds) {
      continue;
    }
    const before = candle.timestamp < swapMinute;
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

/**
 * Benchmark price of a token at a swap's time, from that pool's minute candles. In order:
 * 1. prev_close: close of the last full minute before the swap's minute (the swap's own minute contains the swap).
 * 2. own_open: open of the swap's own minute.
 * 3. nearest: nearest candle within `maxGapMinutes` of the swap's minute.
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
  return (
    priceFrom(byTimestamp.get(swapMinute - SECONDS_PER_MINUTE), "close", "prev_close") ??
    priceFrom(byTimestamp.get(swapMinute), "open", "own_open") ??
    nearestPrice(candles, swapMinute, maxGapMinutes * SECONDS_PER_MINUTE)
  );
}
