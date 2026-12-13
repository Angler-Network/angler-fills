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
