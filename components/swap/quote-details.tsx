import { routeLabels, type JupiterQuote } from "@/lib/jupiter/schema";
import { fractionToPercent, fromBaseUnits } from "@/lib/base-units";
import type { SwapToken } from "@/lib/solana/tokens";
import { bpsToPercent } from "@/lib/swap/slippage";

type QuoteDetailsProps = {
  quote: JupiterQuote;
  buyToken: SwapToken;
  /** True when the user left Max slippage on Auto. */
  auto: boolean;
};

function Row({ label, children }: { label: string; children: string }) {
  return (
    <div className="flex items-center justify-between gap-2 text-label">
      <span className="text-app-muted">{label}</span>
      <span className="truncate text-right tabular-nums text-app-ink">{children}</span>
    </div>
  );
}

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
