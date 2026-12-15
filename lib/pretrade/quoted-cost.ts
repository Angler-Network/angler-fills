import type Decimal from "decimal.js";
import { midRate, type QuoteAmounts, type SwapShares, swapShares } from "@/lib/jupiter/quoted-cost";
import type { NetworkFeeEstimate } from "@/lib/swap/quote/fee-estimate-schema";
import { BPS_SCALE, Money, parseDecimal, ratioToBps, toDecimalString } from "@/lib/shared/money";
import { LAMPORTS_PER_SOL } from "@/lib/shared/market/swap-cost";

/** A positive decimal price, or null. */
function positive(price: string | null): Decimal | null {
  if (price === null) return null;
  const parsed = parseDecimal(price);
  return parsed.gt(0) ? parsed : null;
}

/** The USD value of a trade's input: its amount in whole tokens times the token's price. Null without a positive price. */
export function inputValueUsd(inAmount: string, decimals: number, priceUsd: string | null): string | null {
  const price = positive(priceUsd);
  if (price === null) return null;
  const value = new Money(inAmount).div(new Money(10).pow(decimals)).times(price);
  return value.gt(0) ? toDecimalString(value) : null;
}

type CostFigure = {
  /** All in, in bps of the trade: the share against the arrival mid (`swapShares`) plus the network fee. */
  totalBps: string;
  /** That in USD. Null without a value in USD. */
  totalUsd: string | null;
  /** Its parts in bps: what the size loses against the $1 reference, the route's pool fees and spread, the network fee. */
  impactBps: string;
  spreadBps: string;
  networkFeeBps: string;
};

export type QuotedCost = {
  status: "priced";
  /** The trade's input at its Coingecko price: it scales the shares to dollars and never enters them. */
  valueInUsd: string | null;
  /** The fee the swap of this quote is expected to pay (`networkFeeEstimate`). Null usd when there is no SOL price. */
  networkFee: { baseLamports: number; priorityLamports: number; lamports: number; usd: string | null };
  /** At the quote's `outAmount`. */
  expected: CostFigure;
  /** At the quote's `otherAmountThreshold`: the least the swap can pay out within its slippage. */
  worstCase: CostFigure;
  /** The quotes the shares come from: at size, and the $1 reference one way and the other. */
  size: QuoteAmounts;
  reference: QuoteAmounts;
  sellReference: QuoteAmounts;
  /** The arrival mid of the pair, output per input in base units (`midRate`). */
  midRate: string;
  /** Jupiter's own estimate, for information: it is inside `outAmount` already. */
  priceImpactFraction: string;
};

export type QuotedCostInput = {
  quote: QuoteAmounts & { otherAmountThreshold: string; priceImpactPct: string };
  /** The pair at about $1, the trade's direction. */
  reference: QuoteAmounts;
  /** The pair at about $1 the other way: output for input. */
  sellReference: QuoteAmounts;
  valueInUsd: string | null;
  solPriceUsd: string | null;
  networkFee: NetworkFeeEstimate;
};

const bps = (share: string) => parseDecimal(share).times(BPS_SCALE);

function figure(shares: SwapShares, value: Decimal | null, feeUsd: Decimal | null): CostFigure {
  const feeBps = value === null || feeUsd === null ? new Money(0) : ratioToBps(feeUsd, value);
  const total = bps(shares.total).plus(feeBps);
  return {
    totalBps: toDecimalString(total),
    totalUsd: value === null ? null : toDecimalString(value.times(total).div(BPS_SCALE)),
    impactBps: toDecimalString(bps(shares.impact)),
    spreadBps: toDecimalString(bps(shares.spread)),
    networkFeeBps: toDecimalString(feeBps),
  };
}

/**
 * The all-in cost of the swap, the one the guard and the backtest count for a swap: its share against the arrival mid
 * of the pair (`swapShares`: two $1 quotes, one each way), which holds the size's impact and the route's pool fees and
 * spread, plus the network fee the swap is expected to pay with its priority fee. No pool price enters the share, so a
 * stablecoin priced at 1.001 or an old pool price cannot pass for a cost or a discount; the Coingecko value of the input
 * only turns it into dollars. The worst case is the same at the minimum the slippage limit lets the swap pay out.
 */
export function quotedCost({
  quote,
  reference,
  sellReference,
  valueInUsd,
  solPriceUsd,
  networkFee,
}: QuotedCostInput): QuotedCost {
  const value = positive(valueInUsd);
  const solPrice = positive(solPriceUsd);
  const feeUsd = solPrice === null ? null : new Money(networkFee.lamports).div(LAMPORTS_PER_SOL).times(solPrice);
  const size = { inAmount: quote.inAmount, outAmount: quote.outAmount };
  const worst = { inAmount: quote.inAmount, outAmount: quote.otherAmountThreshold };
  return {
    status: "priced",
    valueInUsd: value === null ? null : toDecimalString(value),
    networkFee: {
      baseLamports: networkFee.baseLamports,
      priorityLamports: networkFee.priorityLamports,
      lamports: networkFee.lamports,
      usd: feeUsd === null ? null : toDecimalString(feeUsd),
    },
    expected: figure(swapShares(size, reference, sellReference), value, feeUsd),
    worstCase: figure(swapShares(worst, reference, sellReference), value, feeUsd),
    size,
    reference: { inAmount: reference.inAmount, outAmount: reference.outAmount },
    sellReference: { inAmount: sellReference.inAmount, outAmount: sellReference.outAmount },
    midRate: toDecimalString(midRate(reference, sellReference)),
    // The sign differs between Jupiter's endpoints (a loss is negative on Ultra), so the card shows the magnitude.
    priceImpactFraction: toDecimalString(parseDecimal(quote.priceImpactPct).abs()),
  };
}
