import type { ExpectedCost } from "./expected-cost";
import { parseDecimal, ratioToBps, toDecimalString } from "@/lib/shared/money";

/** Below this many bps the gap is rounding between two prices of the same thing, not a difference worth a number. */
const SAME_PRICE_BPS = "0.01";

type PricedCost = Extract<ExpectedCost, { status: "priced" }>;

export type PriceGap = { kind: "better"; bps: string } | { kind: "same" };

/**
 * Whether the fill beats the Coingecko price, from the price cost alone (the network fee is not a price). The route
 * prices the token at its pool and Coingecko at an aggregate of pools, so the two can differ by more than the cost of
 * the trade: a negative price cost is that gap, not a discount. Null when the price cost is zero or positive.
 */
export function priceGap(cost: PricedCost): PriceGap | null {
  const priceCost = parseDecimal(cost.expected.priceCostUsd);
  if (!priceCost.lt(0)) return null;
  const bps = ratioToBps(priceCost.neg(), parseDecimal(cost.valueInUsd));
  return bps.lt(SAME_PRICE_BPS) ? { kind: "same" } : { kind: "better", bps: toDecimalString(bps) };
}

/**
 * The token whose price the gap is about: the side of the trade that is not a quote asset. When both or neither side
 * is one, the bought side, as the report counts a swap.
 */
export function gapToken<T extends { mint: string }>(sell: T, buy: T, quoteAssets: readonly string[]): T {
  const sellIsQuote = quoteAssets.includes(sell.mint);
  const buyIsQuote = quoteAssets.includes(buy.mint);
  return buyIsQuote && !sellIsQuote ? sell : buy;
}
