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

/**
 * The trade's round trip from Jupiter alone, as shares of the size. `total` is the direct round trip: buy at size, sell
 * what that bought straight back at size, 1 - back / in. It holds everything both swaps pay: each one's price impact,
 * and the route's pool fees and spread, which a $1 reference quote pays too and so leaves out of `entryImpact` and
 * `exitImpact`. `route` is that part, total less both impacts, never below 0. Each swap pays its own impact and half the
 * route, so `entry + exit = total`; when the impacts alone exceed the total, they are scaled down to it.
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
  const zero = new Money(0);
  const back = parseDecimal(exit.size.outAmount).div(parseDecimal(entry.size.inAmount));
  const total = Money.max(new Money(1).minus(back), zero);
  const entryImpact = parseDecimal(sizeCostShare(entry.size, entry.reference));
  const exitImpact = parseDecimal(sizeCostShare(exit.size, exit.reference));
  const impacts = entryImpact.plus(exitImpact);
  const route = Money.max(total.minus(impacts), zero);
  const scale = impacts.gt(total) && impacts.gt(0) ? total.div(impacts) : new Money(1);
  const half = route.div(2);
  return {
    total: toDecimalString(total),
    entry: toDecimalString(entryImpact.times(scale).plus(half)),
    exit: toDecimalString(exitImpact.times(scale).plus(half)),
    entryImpact: toDecimalString(entryImpact),
    exitImpact: toDecimalString(exitImpact),
    route: toDecimalString(route),
  };
}
