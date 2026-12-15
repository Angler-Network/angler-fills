import type { MinuteCandle } from "@/lib/shared/market/candle";
import { BPS_SCALE, parseDecimal, toDecimalString } from "@/lib/shared/money";
import { type MarketPrice, marketPrice } from "@/lib/shared/market/market-price";
import type { Side } from "@/lib/headline/types";
import { MS_PER_SECOND } from "@/lib/shared/time";

/** The steps of a headline order, in the order they happen. A backtest has the first two and its entry. */
export const TIMELINE_STEPS = ["published", "received", "matched", "entry", "sent", "landed"] as const;

export type TimelineStepKey = (typeof TIMELINE_STEPS)[number];

/** A moment as it was recorded: epoch milliseconds, or null when it was not recorded. Never estimated. */
export type StepTime = { key: TimelineStepKey; atMs: number | null };

export type TimelineStep = {
  key: TimelineStepKey;
  /** ISO time, or null: not recorded. */
  at: string | null;
  /** Seconds since the step before it that has a time, three places. Null for the first, or with no time. */
  secondsFromPrevious: string | null;
  /** Seconds since the publisher's time. Null when either time is missing. */
  secondsFromPublished: string | null;
  /** The pool's price at that moment, by the report's arrival-price rule (`marketPrice`). Null: no candle near it. */
  price: MarketPrice | null;
  /** The move of the price since the publisher's time, in bps, in the direction of the order's side (+ is against it). */
  moveBps: string | null;
};

const SECOND_PLACES = 3;
const MOVE_PLACES = 2;

function seconds(fromMs: number, toMs: number): string {
  return toDecimalString(
    parseDecimal(String(toMs - fromMs))
      .div(MS_PER_SECOND)
      .toDecimalPlaces(SECOND_PLACES),
  );
}

/**
 * Prices each recorded moment of an order from the pool's minute candles and measures the move since the publisher's
 * time. The price at a moment is the close of the last full minute before it (the arrival price of the report), so a
 * reader can redo every figure from the candles. For a buy a rise is the part of the move that was already in the price;
 * for a sell, a fall. A moment that was not recorded, or that has no candle within `maxGapMinutes`, has no figure.
 */
export function buildTimeline(
  times: readonly StepTime[],
  candles: readonly MinuteCandle[],
  side: Side,
  maxGapMinutes: number,
): TimelineStep[] {
  const priceAt = (atMs: number | null) =>
    atMs === null ? null : marketPrice(candles, Math.floor(atMs / MS_PER_SECOND), maxGapMinutes);
  const published = times.find((step) => step.key === "published")?.atMs ?? null;
  const base = priceAt(published);
  let previous: number | null = null;
  return times.map(({ key, atMs }) => {
    const price = priceAt(atMs);
    const move =
      base === null || price === null
        ? null
        : parseDecimal(price.price).div(parseDecimal(base.price)).minus(1).times(BPS_SCALE);
    const step: TimelineStep = {
      key,
      at: atMs === null ? null : new Date(atMs).toISOString(),
      secondsFromPrevious: atMs === null || previous === null ? null : seconds(previous, atMs),
      secondsFromPublished: atMs === null || published === null ? null : seconds(published, atMs),
      price,
      moveBps:
        move === null ? null : toDecimalString((side === "buy" ? move : move.neg()).toDecimalPlaces(MOVE_PLACES)),
    };
    if (atMs !== null) previous = atMs;
    return step;
  });
}
