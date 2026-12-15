import { routeLabels, type JupiterQuote } from "@/lib/jupiter/schema";
import { formatPercent } from "@/lib/shared/format";
import { amountOfUnits } from "@/lib/solana/scaled-ui/scaled-ui";
import type { SwapToken } from "@/lib/solana/tokens";
import { bpsToPercent } from "@/lib/swap/quote/slippage";
import { MS_PER_SECOND } from "@/lib/shared/time";
import { Row } from "./pre-trade/row";

type QuoteDetailsProps = {
  quote: JupiterQuote;
  buyToken: SwapToken;
  /** True when the user left Max slippage on Auto. */
  auto: boolean;
  /** When the quote was fetched, in ms: the multiplier of a scaled token is the one in force then. */
  at: number;
};

export function QuoteDetails({ quote, buyToken, auto, at }: QuoteDetailsProps) {
  const route = routeLabels(quote);
  const seconds = Math.floor(at / MS_PER_SECOND);
  const receive = amountOfUnits(quote.outAmount, buyToken.decimals, buyToken.scaledUi, seconds);
  const minimum = amountOfUnits(quote.otherAmountThreshold, buyToken.decimals, buyToken.scaledUi, seconds);
  return (
    <div className="flex flex-col gap-1.5 rounded-inset border border-app-hairline p-2.5">
      <Row label="You receive (estimate)">{`${receive.ui} ${buyToken.symbol}`}</Row>
      <Row label="Minimum received">{`${minimum.ui} ${buyToken.symbol}`}</Row>
      {buyToken.scaledUi && (
        <Row label="Raw amount on-chain">{`${receive.raw} ${buyToken.symbol} x ${receive.multiplier} = ${receive.ui}`}</Row>
      )}
      <Row label="Price impact">{formatPercent(quote.priceImpactPct)}</Row>
      <Row label="Max slippage">{`${bpsToPercent(quote.slippageBps)}${auto ? " (auto)" : ""}`}</Row>
      <Row label="Platform fee">None</Row>
      {route.length > 0 && <Row label="Route">{route.join(", then ")}</Row>}
      {buyToken.scaledUi && (
        <p className="text-caption text-app-muted">
          {buyToken.symbol} is a scaled token: your wallet shows its raw amount times a multiplier. The multiplier is
          from the mint&apos;s scaledUiAmountConfig extension, read {buyToken.scaledUi.readAt.slice(0, 19)} UTC.
        </p>
      )}
    </div>
  );
}
