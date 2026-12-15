import type Decimal from "decimal.js";
import { firstCandleOpeningAtOrAfter, type OpenCandle } from "@/lib/shared/market/entry-exit";
import { BPS_SCALE, Money, parseDecimal } from "@/lib/shared/money";
import type { GaugeParams, SampleItem } from "../types";
import { SECONDS_PER_MINUTE } from "@/lib/shared/time";

export type PastMove =
  | { status: "priced"; item: Omit<SampleItem, "newsId" | "mint" | "symbol" | "ingestedAt"> }
  | { status: "no_price" }
  | { status: "small_move" };

type PastMoveParams = Pick<GaugeParams, "horizonMinutes" | "minMoveBps" | "maxGapMinutes">;

/**
 * The move of a past item: the open of the first candle at or after its publication (p0) to the open of the first
 * candle at or after the publication plus the horizon (pH). `candles` come from `usableCandles`. With no candle for
 * either point the item is outside what Coingecko has for the pool ("no_price"). An item that moved less than
 * `minMoveBps` has no move to be late for ("small_move"); the comparison is exact, so a move of exactly the limit counts.
 */
export function pastMove(candles: readonly OpenCandle[], publishedAt: number, params: PastMoveParams): PastMove {
  const start = firstCandleOpeningAtOrAfter(candles, publishedAt, params.maxGapMinutes);
  const end = firstCandleOpeningAtOrAfter(
    candles,
    publishedAt + params.horizonMinutes * SECONDS_PER_MINUTE,
    params.maxGapMinutes,
  );
  if (start === null || end === null) return { status: "no_price" };
  const p0 = parseDecimal(start.price);
  const move = parseDecimal(end.price).minus(p0).abs();
  if (move.times(BPS_SCALE).lt(parseDecimal(params.minMoveBps).times(p0))) return { status: "small_move" };
  return { status: "priced", item: { publishedAt, p0: start.price, pH: end.price, candles } };
}

const NO_SHARE = new Money(0);
const WHOLE_SHARE = new Money(1);

/**
 * The share of the move that was done `ageSeconds` after the item reached the app: (p(a) - p0) / (pH - p0), clamped to
 * 0 to 1, with p(a) the open of the first candle at or after `ingestedAt` plus the age. The sign of the move cancels, so
 * a fall works like a rise. From the end of the horizon on the move counts as done. Null when no candle opens within the
 * gap of that time.
 */
export function shareDoneAt(
  item: SampleItem,
  ageSeconds: number,
  params: Pick<GaugeParams, "horizonMinutes" | "maxGapMinutes">,
): Decimal | null {
  const time = item.ingestedAt + ageSeconds;
  const p0 = parseDecimal(item.p0);
  if (time >= item.publishedAt + params.horizonMinutes * SECONDS_PER_MINUTE) return WHOLE_SHARE;
  const candle = firstCandleOpeningAtOrAfter(item.candles, time, params.maxGapMinutes);
  if (candle === null) return null;
  const done = parseDecimal(candle.price).minus(p0).div(parseDecimal(item.pH).minus(p0));
  return Money.min(Money.max(done, NO_SHARE), WHOLE_SHARE);
}
