import { type JupiterQuote, routeLabels } from "@/lib/jupiter/schema";
import { BPS_SCALE, Money, parseDecimal, ratioToBps, toDecimalString } from "@/lib/shared/money";
import { computeExpectedCost } from "@/lib/pretrade/expected-cost";
import { priceGap } from "@/lib/pretrade/price-gap";
import { priceForCost } from "@/lib/pretrade/scaled-price";
import type { PoolPricing } from "@/lib/solana/scaled-ui/scaled-unit";
import { sizeToBaseUnits } from "../arm/trigger/size";
import type { OneWay, QuoteRead, QuotedToken, SizedSwap, TradeCost } from "./quote-check-schema";
import { type RoundTrip, roundTripShares, sizeCostBps, sizeImpact } from "@/lib/jupiter/quoted-cost";
import type { CostEstimate, FeeParams, Side } from "../types";

/** The rule's token as the backtest read it: decimals and price in its main pool as Coingecko gives them, and its mint's scaled UI pricing. */
export type TokenAsRead = {
  mint: string;
  symbol: string;
  decimals: number | undefined;
  poolPriceUsd: string | null;
  pricing: PoolPricing | null;
};

/** What decides the unit of a scaled UI amount token's price (`priceForCost`). */
export type PriceUnitSettings = { tolerancePercent: number; nowSeconds: number };

/** One swap of the rule at its size, or why it cannot be quoted. `amount` is the input's base units. */
export type QuotePlan = { input: QuotedToken; output: QuotedToken; amount: string } | { reason: string };

/**
 * The swap that opens the rule's trade: a buy pays USDC for the token, a sell pays the token for USDC. The amount is the
 * rule's USD size at the input's Coingecko price, in the unit the quote counts (raw for a scaled UI amount token),
 * rounded down.
 */
export function planQuote(
  side: Side,
  sizeUsd: string,
  token: TokenAsRead,
  usdc: QuotedToken,
  unit: PriceUnitSettings,
): QuotePlan {
  if (token.mint === usdc.mint) return { reason: "The rule's token is USDC, the token the quote is counted in." };
  if (token.decimals === undefined) {
    return { reason: `Coingecko gives no decimals for ${token.symbol}, so the size cannot be set in it.` };
  }
  const { priceUsd, scaledUi } = priceForCost(
    token.mint,
    token.poolPriceUsd,
    token.pricing,
    unit.tolerancePercent,
    unit.nowSeconds,
  );
  if (priceUsd === null || !parseDecimal(priceUsd).gt(0)) {
    return {
      reason:
        scaledUi === undefined
          ? `Coingecko has no price for ${token.symbol} in its main pool.`
          : `The unit of Coingecko's price for ${token.symbol}, a scaled UI amount token, could not be decided.`,
    };
  }
  const priced: QuotedToken = { mint: token.mint, symbol: token.symbol, decimals: token.decimals, priceUsd };
  if (scaledUi !== undefined) priced.scaledUi = scaledUi;
  const [input, output] = side === "buy" ? [usdc, priced] : [priced, usdc];
  const amount = sizeToBaseUnits(sizeUsd, input.priceUsd, input.decimals);
  if (amount === null) return { reason: `The rule's size is less than one base unit of ${input.symbol}.` };
  return { input, output, amount };
}

/** The backtest's cost of one swap at the rule's size: the impact of the entry leg plus one network fee, in bps of the size. */
export function estimatePerLegBps(estimate: CostEstimate): string {
  const fee = estimate.networkFee.usdPerLeg === null ? new Money(0) : parseDecimal(estimate.networkFee.usdPerLeg);
  const perLeg = parseDecimal(estimate.entry.impactUsd).plus(fee);
  return toDecimalString(ratioToBps(perLeg, parseDecimal(estimate.sizeUsd)));
}

/** The entry quote's own figures, and its cost against Coingecko's prices: the fallback without sized quotes. */
export type QuoteFigures = Pick<QuoteRead, "inAmount" | "outAmount" | "route" | "valueInUsd" | "networkFeeUsd"> & {
  oneWay: OneWay;
};

const units = (baseUnits: string, decimals: number) => new Money(baseUnits).div(new Money(10).pow(decimals));

/**
 * The quoted swap by the swap card's pre-trade math (`computeExpectedCost`): both amounts at the tokens' Coingecko
 * prices, plus the network fee at the backtest's SOL price. Null when a price or an amount is not positive.
 */
export function quoteFigures(
  side: Side,
  quote: JupiterQuote,
  plan: { input: QuotedToken; output: QuotedToken },
  cost: FeeParams,
): QuoteFigures | null {
  const { input, output } = plan;
  const priced = computeExpectedCost({
    quote,
    input,
    output,
    solPriceUsd: cost.solPriceUsd,
    networkFeeLamports: cost.networkFeeLamports,
  });
  if (priced.status !== "priced") return null;
  const tokens = side === "buy" ? units(quote.outAmount, output.decimals) : units(quote.inAmount, input.decimals);
  if (!tokens.gt(0)) return null;
  const { expected } = priced;
  const usdcValue = parseDecimal(side === "buy" ? priced.valueInUsd : expected.valueOutUsd);
  const gap = priceGap(priced);
  return {
    inAmount: quote.inAmount,
    outAmount: quote.outAmount,
    route: routeLabels(quote),
    valueInUsd: priced.valueInUsd,
    networkFeeUsd: priced.networkFee.usd,
    oneWay: {
      valueOutUsd: expected.valueOutUsd,
      priceCostUsd: expected.priceCostUsd,
      fillPriceUsd: toDecimalString(usdcValue.div(tokens)),
      costBps: expected.totalBps,
      betterThanPriceBps: gap?.kind === "better" ? gap.bps : null,
    },
  };
}

/**
 * The one cost of the trade. With the sized quotes: the direct round trip (buy at size, sell straight back,
 * `roundTripShares`), split into each swap's impact and half the route's fees, plus one network fee per swap.
 * Without: the entry's one-way cost against Coingecko's prices (fee included) for both swaps.
 */
export function tradeCostOf(
  figures: Pick<QuoteFigures, "valueInUsd" | "networkFeeUsd" | "oneWay">,
  sized: QuoteRead["sized"],
  repeatBps: string,
): TradeCost {
  const fee =
    figures.networkFeeUsd === null
      ? new Money(0)
      : ratioToBps(parseDecimal(figures.networkFeeUsd), parseDecimal(figures.valueInUsd));
  if (sized === null) {
    const oneWay = figures.oneWay.costBps;
    return {
      method: "one_way_against_coingecko",
      entryBps: oneWay,
      exitBps: oneWay,
      entryImpactBps: null,
      exitImpactBps: null,
      routeBps: null,
      networkFeeBps: toDecimalString(fee),
      roundTripBps: toDecimalString(parseDecimal(oneWay).times(2)),
      repeatBps,
    };
  }
  const trip = roundTripOf(sized);
  const bps = (share: string) => parseDecimal(share).times(BPS_SCALE);
  const entry = bps(trip.entry).plus(fee);
  const exit = bps(trip.exit).plus(fee);
  return {
    method: "sized_quotes",
    entryBps: toDecimalString(entry),
    exitBps: toDecimalString(exit),
    entryImpactBps: toDecimalString(bps(trip.entryImpact)),
    exitImpactBps: toDecimalString(bps(trip.exitImpact)),
    routeBps: toDecimalString(bps(trip.route)),
    networkFeeBps: toDecimalString(fee),
    roundTripBps: toDecimalString(entry.plus(exit)),
    repeatBps,
  };
}

/** The round trip of the sized quotes the answer carries. */
function roundTripOf(sized: NonNullable<QuoteRead["sized"]>): RoundTrip {
  const pair = (swap: SizedSwap) => ({
    size: { inAmount: swap.inAmount, outAmount: swap.outAmount },
    reference: { inAmount: swap.referenceInAmount, outAmount: swap.referenceOutAmount },
  });
  return roundTripShares(pair(sized.entry), pair(sized.exit));
}

/** One swap measured by its quote at size and its reference quote. */
export function sizedSwapOf(size: JupiterQuote, reference: JupiterQuote): SizedSwap {
  const impact = sizeImpact(size, reference).times(BPS_SCALE);
  return {
    inAmount: size.inAmount,
    outAmount: size.outAmount,
    referenceInAmount: reference.inAmount,
    referenceOutAmount: reference.outAmount,
    route: routeLabels(size),
    impactBps: toDecimalString(impact),
    costBps: sizeCostBps(size, reference),
  };
}

/**
 * The share of the size the entry and the exit swaps cost. With the sized quotes: each swap's share of the direct round
 * trip (`roundTripShares`), which needs no price. Without: the entry quote against Coingecko's prices, max(priceCost, 0) / valueIn, for both swaps. The
 * network fee is not in it: the estimate adds its own fee per swap.
 */
export function quotedSharesOf(read: Pick<QuoteRead, "sized" | "oneWay" | "valueInUsd">): {
  entry: string;
  exit: string;
} {
  if (read.sized !== null) {
    const { entry, exit } = roundTripOf(read.sized);
    return { entry, exit };
  }
  if (read.oneWay === null) return { entry: "0", exit: "0" };
  const cost = Money.max(parseDecimal(read.oneWay.priceCostUsd), new Money(0));
  const share = toDecimalString(cost.div(parseDecimal(read.valueInUsd)));
  return { entry: share, exit: share };
}
