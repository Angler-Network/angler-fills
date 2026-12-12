import { fromBaseUnits } from "@/lib/base-units";
import { formatRateParts, formatTokenAmount, formatTokenPrice, formatUsd, formatUsdSize } from "@/lib/format";
import { parseDecimal } from "@/lib/money";
import { tradePriceUnitText } from "@/lib/solana/scaled-unit";
import type { QuoteCheck, QuoteRead } from "@/lib/headline/quote-check-schema";

export type QuoteVerdict = { tone: "ink" | "warn" | "muted"; text: string };

/** "Buying $1,000 of JUP": the one swap the quote is for. */
export function quotedSwapText(check: Pick<QuoteCheck, "side" | "sizeUsd">, symbol: string): string {
  return `${check.side === "buy" ? "Buying" : "Selling"} ${formatUsdSize(check.sizeUsd)} of ${symbol}`;
}

/**
 * Which way the estimate errs today. Below the quote is the warning: the backtest then counts less cost than a fill
 * would pay, so its results read better than they would trade.
 */
export function quoteVerdict(read: Pick<QuoteRead, "differenceBps">): QuoteVerdict {
  const difference = parseDecimal(read.differenceBps);
  const gap = formatRateParts(difference.abs()).basis;
  // A gap that the formatter shows as zero is said as a match, never as "0 bps above".
  if (gap === formatRateParts("0").basis) return { tone: "muted", text: "The estimate matches the quote." };
  if (difference.gt(0)) {
    return {
      tone: "ink",
      text: `The estimate is ${gap} above the quote: the backtest counts more cost per swap than Jupiter charges now.`,
    };
  }
  return {
    tone: "warn",
    text: `The estimate is ${gap} below the quote: the backtest counts less cost per swap than Jupiter charges now, so its net results read better than a fill today would.`,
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
      ? "No SOL price, so no network fee, as in the estimate."
      : `Network fee ${formatUsd(read.networkFeeUsd)} per swap, at the backtest's SOL price.`,
  ];
  if (read.route.length > 0) parts.push(`Route: ${read.route.join(", ")}.`);
  if (read.betterThanPriceBps !== null) {
    parts.push(
      `The quote fills ${formatRateParts(read.betterThanPriceBps).basis} better than Coingecko's price, counted as no price cost: the route trades in other pools than the priced one.`,
    );
  }
  if (token.scaledUi !== undefined) parts.push(tradePriceUnitText(token.scaledUi, symbol));
  return parts.join(" ");
}
