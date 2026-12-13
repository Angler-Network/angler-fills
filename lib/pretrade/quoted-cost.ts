import type Decimal from "decimal.js";
import { type QuoteAmounts, referenceAmount, sizeCostShare } from "@/lib/jupiter/quoted-cost";
import { BPS_SCALE, Money, parseDecimal, ratioToBps, toDecimalString } from "@/lib/money";
import { LAMPORTS_PER_SOL } from "@/lib/report/swap-cost";

/**
 * The reference amount moves with every price read; two significant digits keep it the same request while the price
 * moves a little, so the card does not read a new reference quote on each refresh. The share needs only a small size.
 */
const REFERENCE_SIGNIFICANT_DIGITS = 2;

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

/** The input amount of the reference quote: about `referenceUsd` of the trade's input, rounded so it stays stable. */
export function referenceInAmount(inAmount: string, valueUsd: string, referenceUsd: string): string {
  const scaled = parseDecimal(referenceAmount(inAmount, valueUsd, referenceUsd));
  const rounded = scaled.toSignificantDigits(REFERENCE_SIGNIFICANT_DIGITS, Money.ROUND_DOWN);
  return toDecimalString(Money.max(rounded, new Money(1)));
}

type CostFigure = {
  /** The share of the trade the size costs, against the reference rate, in bps. Never below 0. */
  sizeBps: string;
  /** That share of the trade's value. Null without a value in USD. */
  sizeUsd: string | null;
  /** Size cost plus the network fee. Null without a value in USD. */
  totalUsd: string | null;
  /** total / value x 10000; the size cost alone when the fee cannot be priced. */
  totalBps: string;
};

export type QuotedCost = {
  status: "priced";
  /** The trade's input at its Coingecko price: it scales the share to dollars and never enters the share. */
  valueInUsd: string | null;
  /** Null usd when there is no SOL price: the totals then leave the network fee out. */
  networkFee: { lamports: number; usd: string | null };
  /** At the quote's `outAmount`. */
  expected: CostFigure;
  /** At the quote's `otherAmountThreshold`: the least the swap can pay out within its slippage. */
  worstCase: CostFigure;
  /** The two quotes the share comes from. */
  size: QuoteAmounts;
  reference: QuoteAmounts;
  /** Jupiter's own estimate, for information: it is inside `outAmount` already. */
  priceImpactFraction: string;
};

export type QuotedCostInput = {
  quote: QuoteAmounts & { otherAmountThreshold: string; priceImpactPct: string };
  reference: QuoteAmounts;
  valueInUsd: string | null;
  solPriceUsd: string | null;
  networkFeeLamports: number;
};

function figure(share: string, value: Decimal | null, feeUsd: Decimal | null): CostFigure {
  const sizeBps = toDecimalString(parseDecimal(share).times(BPS_SCALE));
  if (value === null) return { sizeBps, sizeUsd: null, totalUsd: null, totalBps: sizeBps };
  const sizeUsd = value.times(parseDecimal(share));
  const total = sizeUsd.plus(feeUsd ?? 0);
  return {
    sizeBps,
    sizeUsd: toDecimalString(sizeUsd),
    totalUsd: toDecimalString(total),
    totalBps: toDecimalString(ratioToBps(total, value)),
  };
}

/**
 * The cost of the swap from two Jupiter quotes of the same pair (`sizeCostShare`): the share the trade loses to its
 * size against a quote of about one dollar, times the trade's value, plus the network fee. No pool price enters the
 * share, so a stablecoin priced at 1.001 or an old pool price cannot pass for a cost or a discount. The worst case is
 * the same share at the minimum the slippage limit lets the swap pay out.
 */
export function quotedCost({
  quote,
  reference,
  valueInUsd,
  solPriceUsd,
  networkFeeLamports,
}: QuotedCostInput): QuotedCost {
  const value = positive(valueInUsd);
  const solPrice = positive(solPriceUsd);
  const feeUsd = solPrice === null ? null : new Money(networkFeeLamports).div(LAMPORTS_PER_SOL).times(solPrice);
  const size = { inAmount: quote.inAmount, outAmount: quote.outAmount };
  const worst = { inAmount: quote.inAmount, outAmount: quote.otherAmountThreshold };
  return {
    status: "priced",
    valueInUsd: value === null ? null : toDecimalString(value),
    networkFee: { lamports: networkFeeLamports, usd: feeUsd === null ? null : toDecimalString(feeUsd) },
    expected: figure(sizeCostShare(size, reference), value, feeUsd),
    worstCase: figure(sizeCostShare(worst, reference), value, feeUsd),
    size,
    reference: { inAmount: reference.inAmount, outAmount: reference.outAmount },
    // The sign differs between Jupiter's endpoints (a loss is negative on Ultra), so the card shows the magnitude.
    priceImpactFraction: toDecimalString(parseDecimal(quote.priceImpactPct).abs()),
  };
}
