import { fromBaseUnits } from "@/lib/base-units";
import { formatRateParts, formatTokenAmount, formatTokenPrice, formatUsd, formatUsdSize } from "@/lib/format";
import { BPS_SCALE, Money, parseDecimal, toDecimalString } from "@/lib/money";
import { tradePriceUnitText } from "@/lib/solana/scaled-unit";
import type { QuoteCheck, QuoteRead } from "@/lib/headline/quote-check-schema";

export type QuoteVerdict = { tone: "ink" | "warn" | "muted"; text: string };

/** "Buying $1,000 of JUP": the one swap the quote is for. */
export function quotedSwapText(check: Pick<QuoteCheck, "side" | "sizeUsd">, symbol: string): string {
  return `${check.side === "buy" ? "Buying" : "Selling"} ${formatUsdSize(check.sizeUsd)} of ${symbol}`;
}

/**
 * Which way the pool model errs today against the quote. The trades pay the quote when it is read, so this says how far
 * the fallback would be off; below the quote is the warning: the model would count less cost than a fill pays.
 */
export function quoteVerdict(read: Pick<QuoteRead, "differenceBps">): QuoteVerdict {
  const difference = parseDecimal(read.differenceBps);
  const gap = formatRateParts(difference.abs()).basis;
  // A gap that the formatter shows as zero is said as a match, never as "0 bps above".
  if (gap === formatRateParts("0").basis) return { tone: "muted", text: "The pool model matches the quote." };
  if (difference.gt(0)) {
    return {
      tone: "ink",
      text: `The pool model is ${gap} above the quote: it would count more cost per swap than Jupiter charges now.`,
    };
  }
  return {
    tone: "warn",
    text: `The pool model is ${gap} below the quote: it would count less cost per swap than Jupiter charges now.`,
  };
}

/** The figures behind the quote's cost, so a reader can redo it: amounts, prices, fee and route. */
export function quoteDetailText(read: QuoteRead, side: QuoteCheck["side"], symbol: string): string {
  const { input, output } = read;
  const [token, usdc] = side === "buy" ? [output, input] : [input, output];
  const amount = (units: string, of: typeof input) => formatTokenAmount(fromBaseUnits(units, of.decimals), of.symbol);
  const parts = [
    `${amount(read.inAmount, input)} for ${amount(read.outAmount, output)}: ${formatTokenPrice(read.fillPriceUsd)} per ${symbol}, against Coingecko's ${formatTokenPrice(token.priceUsd)} in ${read.pricePool.name}, the price of its last trade; ${usdc.symbol} at ${formatTokenPrice(usdc.priceUsd)}.`,
    read.networkFeeUsd === null
      ? "No SOL price, so no network fee, as in the trades."
      : `Network fee ${formatUsd(read.networkFeeUsd)} per swap, at the backtest's SOL price.`,
  ];
  if (read.route.length > 0) parts.push(`Route: ${read.route.join(", ")}.`);
  if (read.sized !== null) {
    const { entry, exit } = read.sized;
    const reference = `${read.sized.referenceUsd} USD reference`;
    parts.push(
      `Entry at size: ${amount(entry.inAmount, input)} for ${amount(entry.outAmount, output)}; ${reference}: ${amount(entry.referenceInAmount, input)} for ${amount(entry.referenceOutAmount, output)}.`,
      `Exit at size: ${amount(exit.inAmount, output)} for ${amount(exit.outAmount, input)}; ${reference}: ${amount(exit.referenceInAmount, output)} for ${amount(exit.referenceOutAmount, input)}.`,
    );
  }
  if (read.betterThanPriceBps !== null) {
    parts.push(
      `The quote fills ${formatRateParts(read.betterThanPriceBps).basis} better than Coingecko's price, counted as no price cost: the route trades in other pools than the priced one.`,
    );
  }
  if (token.scaledUi !== undefined) parts.push(tradePriceUnitText(token.scaledUi, symbol));
  return parts.join(" ");
}

/** The network fee of one swap in bps of the size, 0 without a SOL price. */
function feeBps(read: Pick<QuoteRead, "networkFeeUsd" | "valueInUsd">) {
  const fee = read.networkFeeUsd === null ? new Money(0) : parseDecimal(read.networkFeeUsd);
  return fee.div(parseDecimal(read.valueInUsd)).times(BPS_SCALE);
}

type CostRead = Pick<QuoteRead, "sized" | "costBps" | "networkFeeUsd" | "valueInUsd">;

/**
 * What the entry swap of every trade pays, in bps of the size: its measured cost against the reference quote plus the
 * network fee when the sized quotes were read, else the one-way cost against Coingecko's price.
 */
export function tradeCostPerSwapBps(read: CostRead): string {
  if (read.sized === null) return read.costBps;
  return toDecimalString(parseDecimal(read.sized.entry.costBps).plus(feeBps(read)));
}

/** The same for the exit swap. */
export function exitCostBps(read: CostRead): string {
  if (read.sized === null) return read.costBps;
  return toDecimalString(parseDecimal(read.sized.exit.costBps).plus(feeBps(read)));
}

/** The pool model against what the trades pay: positive when the model would count more. */
export function modelVerdict(check: Pick<QuoteCheck, "estimatePerLegBps">, read: QuoteRead): QuoteVerdict {
  const paid = parseDecimal(tradeCostPerSwapBps(read));
  return quoteVerdict({ differenceBps: toDecimalString(parseDecimal(check.estimatePerLegBps).minus(paid)) });
}
