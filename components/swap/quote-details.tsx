import { routeLabels, type JupiterQuote } from "@/lib/jupiter/schema";
import { fractionToPercent, fromBaseUnits } from "@/lib/base-units";
import type { SwapToken } from "@/lib/solana/tokens";
import { bpsToPercent } from "@/lib/swap/slippage";
import { Row } from "./row";

type QuoteDetailsProps = {
  quote: JupiterQuote;
  buyToken: SwapToken;
  /** True when the user left Max slippage on Auto. */
  auto: boolean;
};

export function QuoteDetails({ quote, buyToken, auto }: QuoteDetailsProps) {
  const route = routeLabels(quote);
  return (
    <div className="flex flex-col gap-1.5 rounded-inset border border-app-hairline p-2.5">
      <Row label="You receive (estimate)">{`${fromBaseUnits(quote.outAmount, buyToken.decimals)} ${buyToken.symbol}`}</Row>
      <Row label="Minimum received">{`${fromBaseUnits(quote.otherAmountThreshold, buyToken.decimals)} ${buyToken.symbol}`}</Row>
      <Row label="Price impact">{`${fractionToPercent(quote.priceImpactPct)}%`}</Row>
      <Row label="Max slippage">{`${bpsToPercent(quote.slippageBps)}${auto ? " (auto)" : ""}`}</Row>
      <Row label="Platform fee">None</Row>
      {route.length > 0 && <Row label="Route">{route.join(" → ")}</Row>}
    </div>
  );
}
