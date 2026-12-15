import { fromBaseUnits } from "@/lib/shared/base-units";
import { formatRateParts, formatTokenAmount, formatTokenPrice, formatUsd, formatUsdSize } from "@/lib/shared/format";
import { tradePriceUnitText } from "@/lib/solana/scaled-ui/scaled-unit";
import type { QuoteCheck, QuoteRead } from "@/lib/headline/quote-check/quote-check-schema";

/** "Buying $1,000 of JUP": the one swap the quote is for. */
export function quotedSwapText(check: Pick<QuoteCheck, "side" | "sizeUsd">, symbol: string): string {
  return `${check.side === "buy" ? "Buying" : "Selling"} ${formatUsdSize(check.sizeUsd)} of ${symbol}`;
}

/** The quotes behind the cost, so a reader can redo it: amounts at size and at the reference, fee, route. */
export function quoteDetailText(read: QuoteRead, side: QuoteCheck["side"], symbol: string): string {
  const { input, output } = read;
  const token = side === "buy" ? output : input;
  const amount = (units: string, of: typeof input) => formatTokenAmount(fromBaseUnits(units, of.decimals), of.symbol);
  const parts: string[] = [];
  if (read.sized !== null) {
    const { entry, exit } = read.sized;
    const reference = `${read.sized.referenceUsd} USD reference`;
    parts.push(
      `Entry at size: ${amount(entry.inAmount, input)} for ${amount(entry.outAmount, output)}; ${reference}: ${amount(entry.referenceInAmount, input)} for ${amount(entry.referenceOutAmount, output)}.`,
      `Exit at size: ${amount(exit.inAmount, output)} for ${amount(exit.outAmount, input)}; ${reference}: ${amount(exit.referenceInAmount, output)} for ${amount(exit.referenceOutAmount, input)}.`,
    );
  } else if (read.oneWay !== null) {
    const usdc = side === "buy" ? input : output;
    parts.push(
      `${amount(read.inAmount, input)} for ${amount(read.outAmount, output)}: ${formatTokenPrice(read.oneWay.fillPriceUsd)} per ${symbol}, against Coingecko's ${formatTokenPrice(token.priceUsd)} in ${read.pricePool.name}; ${usdc.symbol} at ${formatTokenPrice(usdc.priceUsd)}.`,
    );
    if (read.oneWay.betterThanPriceBps !== null) {
      parts.push(
        `The quote fills ${formatRateParts(read.oneWay.betterThanPriceBps).basis} better than Coingecko's price, counted as no price cost.`,
      );
    }
  }
  parts.push(
    read.networkFeeUsd === null
      ? "No SOL price, so no network fee."
      : `Network fee ${formatUsd(read.networkFeeUsd)} per swap, at the backtest's SOL price.`,
  );
  if (read.route.length > 0) parts.push(`Route: ${read.route.join(", ")}.`);
  if (token.scaledUi !== undefined) parts.push(tradePriceUnitText(token.scaledUi, symbol));
  return parts.join(" ");
}
