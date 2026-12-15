import { formatUsdSize } from "@/lib/shared/format";
import type { QuoteCheck } from "@/lib/headline/quote-check/quote-check-schema";

/** How the backtest's cost was measured, by its real source: the pool model is named only on the fallback with no quote. */
export function costMethodText(quote: QuoteCheck["quote"]): string {
  const lead = "The cost is an estimate, not a fill:";
  const legs = "for the entry swap and the exit swap.";
  if (quote.status === "not_read") {
    return `${lead} with no quote, the price impact of the size on the pool's liquidity (constant product) plus the network fee, ${legs}`;
  }
  if (quote.cost.method === "sized_quotes" && quote.sized !== null) {
    return `${lead} each swap measured from today's Jupiter quotes of the pair at the size and at ${formatUsdSize(quote.sized.referenceUsd)}, plus the network fee, ${legs}`;
  }
  return `${lead} today's Jupiter quote at the size against Coingecko's price, one way and counted again for the exit, plus the network fee, ${legs}`;
}
