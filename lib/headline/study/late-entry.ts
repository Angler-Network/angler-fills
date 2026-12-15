import type { PricePoint } from "@/lib/shared/market/candle";
import type Decimal from "decimal.js";
import { directed, priceMoveOf } from "@/lib/headline/engine/backtest";
import type { CloseCandle } from "@/lib/shared/market/entry-exit";
import { isPricedTrade } from "@/lib/headline/engine/priced-trade";
import type { PricedTrade, Rule, TradeResult } from "@/lib/headline/types";
import { BPS_SCALE, Money, parseDecimal, toDecimalString } from "@/lib/shared/money";
import { SECONDS_PER_MINUTE } from "@/lib/shared/time";
import type { LateEntry, LateEntryRow } from "./late-entry-schema";
import { spreadOf } from "./stats";

type LateEntryInput = {
  trades: readonly TradeResult[];
  /** From `usableCloses`: the closes the engine priced the trades on. */
  candles: readonly CloseCandle[];
  side: Rule["side"];
  delayMinutes: number;
};

const grossBps = (side: Rule["side"], entry: PricePoint, exit: PricePoint): Decimal =>
  directed({ side }, priceMoveOf(entry, exit)).times(BPS_SCALE);

/** The engine reads minute candles: a candle closes one minute after it opens. */
const CANDLE_SECONDS = SECONDS_PER_MINUTE;

/** Seconds from the moment Angler read the news to the close of the entry candle, the first eligible close. */
const readToFirstClose = (ingestedAt: number, entry: PricePoint) => entry.candleTime + CANDLE_SECONDS - ingestedAt;

/** The `spreadOf` median and the largest of the trades' seconds from the read to the first eligible close. */
export function readToFirstCloseSpread(
  trades: readonly Pick<PricedTrade, "ingestedAt" | "entry">[],
): LateEntry["readToFirstCloseSeconds"] {
  const seconds = trades.map((trade) => readToFirstClose(trade.ingestedAt, trade.entry));
  return {
    n: seconds.length,
    median: spreadOf(seconds.map((value) => new Money(value))).median,
    max: seconds.length === 0 ? null : Math.max(...seconds),
  };
}

/** Above zero in one and below zero in the other. A zero has no sign, so it flips nothing. */
const flips = (a: Decimal, b: Decimal) => (a.gt(0) && b.lt(0)) || (a.lt(0) && b.gt(0));

/**
 * The rule's priced trades again with the entry `delayMinutes` later and the same exit. The late entry is the close of
 * the candle that opens exactly `delayMinutes` after the entry candle: never a filled minute, never the next candle. A
 * headline without that candle, or whose late candle is not before the exit, is in neither group.
 */
export function lateEntry({ trades, candles, side, delayMinutes }: LateEntryInput): LateEntry {
  const closeAt = new Map(candles.map((candle) => [candle.timestamp, candle.close]));
  const priced = trades.filter(isPricedTrade);
  const rows: LateEntryRow[] = [];
  const excluded: LateEntry["excluded"]["items"] = [];
  const firstClose: Decimal[] = [];
  const late: Decimal[] = [];
  let flipped = 0;
  for (const trade of priced) {
    const { newsId, entry, exit } = trade;
    const lateTime = entry.candleTime + delayMinutes * SECONDS_PER_MINUTE;
    const close = closeAt.get(lateTime);
    if (close === undefined) {
      excluded.push({ newsId, reason: "no_candle" });
      continue;
    }
    if (lateTime >= exit.candleTime) {
      excluded.push({ newsId, reason: "not_before_exit" });
      continue;
    }
    const latePoint = { candleTime: lateTime, price: close };
    const atFirstClose = grossBps(side, entry, exit);
    const delayed = grossBps(side, latePoint, exit);
    firstClose.push(atFirstClose);
    late.push(delayed);
    if (flips(atFirstClose, delayed)) flipped += 1;
    rows.push({
      newsId,
      entry,
      late: latePoint,
      exit,
      grossAtReceiptBps: toDecimalString(atFirstClose),
      grossLateBps: toDecimalString(delayed),
    });
  }
  const medianAtReceiptBps = spreadOf(firstClose).median;
  const medianLateBps = spreadOf(late).median;
  return {
    delayMinutes,
    priced: priced.length,
    blocked: priced.filter((trade) => trade.status !== "taken").length,
    compared: rows.length,
    excluded: { n: excluded.length, items: excluded },
    readToFirstCloseSeconds: readToFirstCloseSpread(priced),
    medianAtReceiptBps,
    medianLateBps,
    differenceOfMediansBps:
      medianAtReceiptBps === null || medianLateBps === null
        ? null
        : toDecimalString(parseDecimal(medianLateBps).minus(parseDecimal(medianAtReceiptBps))),
    flipped,
    rows,
  };
}
