import type Decimal from "decimal.js";
import { BPS_SCALE, Money, parseDecimal, toDecimalString } from "@/lib/money";

/** The amounts of a quote, in base units of its input and its output. */
export type QuoteAmounts = { inAmount: string; outAmount: string };

/**
 * The cost of a swap measured with one source: two quotes of the same pair, one at the trade's size and one at a
 * reference size small enough to move no pool. The share of the size the swap loses to its own size is
 *   1 - (out_size / in_size) / (out_ref / in_ref).
 * Both rates are in the same base units, so no outside price enters: a stablecoin a pool prices at 1.001 or a token
 * price read from a thin pool cancel out. The reference rate pays the route's pool fees too, so this is the cost on
 * top of a small swap's; the network fee is added by the caller.
 */
export function sizeImpact(size: QuoteAmounts, reference: QuoteAmounts): Decimal {
  const rate = (quote: QuoteAmounts) => parseDecimal(quote.outAmount).div(parseDecimal(quote.inAmount));
  const referenceRate = rate(reference);
  if (!referenceRate.gt(0)) throw new RangeError("The reference quote pays out nothing.");
  return new Money(1).minus(rate(size).div(referenceRate));
}

/**
 * The share a swap costs, never below 0: a size that gets a better rate than the reference (a route that splits a
 * large swap well) costs nothing, it does not earn.
 */
export function sizeCostShare(size: QuoteAmounts, reference: QuoteAmounts): string {
  return toDecimalString(Money.max(sizeImpact(size, reference), new Money(0)));
}

/** The same share in bps. */
export function sizeCostBps(size: QuoteAmounts, reference: QuoteAmounts): string {
  return toDecimalString(parseDecimal(sizeCostShare(size, reference)).times(BPS_SCALE));
}

/**
 * Two significant digits: the reference moves with every price read, and rounded it stays the same request while the
 * price moves a little. The headline page and the swap card then ask for the same reference quote.
 */
const REFERENCE_SIGNIFICANT_DIGITS = 2;

/**
 * The input amount of the reference quote: the trade's input scaled down to about `referenceUsd` of its `sizeUsd`,
 * rounded down to two significant digits, at least one base unit. No price is needed: the scale is the same in any unit.
 */
export function referenceAmount(amount: string, sizeUsd: string, referenceUsd: string): string {
  const scaled = parseDecimal(amount).times(parseDecimal(referenceUsd)).div(parseDecimal(sizeUsd));
  const rounded = scaled.toSignificantDigits(REFERENCE_SIGNIFICANT_DIGITS, Money.ROUND_DOWN);
  return toDecimalString(Money.max(rounded.floor(), new Money(1)));
}

/** A swap as two quotes of the same pair: at the trade's size and at the reference size. */
export type SizedPair = { size: QuoteAmounts; reference: QuoteAmounts };

const rateOf = (quote: QuoteAmounts) => parseDecimal(quote.outAmount).div(parseDecimal(quote.inAmount));

/**
 * The arrival mid of a pair, in output per input: the geometric mean of two small reference quotes of the same moment,
 * one each way. A buy at the reference rate gets a little less than the mid and a sell gets a little less back, by the
 * route's pool fees and spread; the mean of the two directions cancels them out.
 *   mid = sqrt(rate(buy reference) / rate(sell reference))
 */
export function midRate(buyReference: QuoteAmounts, sellReference: QuoteAmounts): Decimal {
  const buy = rateOf(buyReference);
  const sell = rateOf(sellReference);
  if (!buy.gt(0) || !sell.gt(0)) throw new RangeError("A reference quote pays out nothing.");
  return buy.div(sell).sqrt();
}

/**
 * What one swap costs against the arrival mid, as shares of its size: `total` = 1 - rate at size / mid, never below 0.
 * Its two parts add up to it exactly: `impact`, what the size loses against the $1 quote of the same direction
 * (`sizeImpact`, never below 0), and `spread`, the rest, which is the route's pool fees and half its spread. When the two
 * $1 quotes disagree (one was read a moment later) the rest can be negative, and it is kept so: the parts must add up.
 * The network fee is added by the caller.
 */
export type SwapShares = { total: string; impact: string; spread: string };

export function swapShares(size: QuoteAmounts, buyReference: QuoteAmounts, sellReference: QuoteAmounts): SwapShares {
  const mid = midRate(buyReference, sellReference);
  const total = Money.max(new Money(1).minus(rateOf(size).div(mid)), new Money(0));
  const impact = parseDecimal(sizeCostShare(size, buyReference));
  return {
    total: toDecimalString(total),
    impact: toDecimalString(impact),
    spread: toDecimalString(total.minus(impact)),
  };
}

/**
 * The trade's round trip from Jupiter alone, as shares of the size: the entry and the exit each priced by `swapShares`
 * against the same arrival mid (the entry's reference one way, the exit's the other), so the backtest, the guard and the
 * swap card count one swap the same. `total` = entry + exit; `route` is the spread part of both.
 */
export type RoundTrip = {
  total: string;
  entry: string;
  exit: string;
  entryImpact: string;
  exitImpact: string;
  route: string;
};

export function roundTripShares(entry: SizedPair, exit: SizedPair): RoundTrip {
  const entryShares = swapShares(entry.size, entry.reference, exit.reference);
  const exitShares = swapShares(exit.size, exit.reference, entry.reference);
  const sum = (a: string, b: string) => toDecimalString(parseDecimal(a).plus(parseDecimal(b)));
  return {
    total: sum(entryShares.total, exitShares.total),
    entry: entryShares.total,
    exit: exitShares.total,
    entryImpact: entryShares.impact,
    exitImpact: exitShares.impact,
    route: sum(entryShares.spread, exitShares.spread),
  };
}
