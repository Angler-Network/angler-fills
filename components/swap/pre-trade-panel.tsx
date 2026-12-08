import { useState } from "react";
import { CoingeckoAttribution } from "@/components/ui/attribution";
import { usePreTrade } from "@/hooks/use-pre-trade";
import type { JupiterQuote } from "@/lib/jupiter/schema";
import type { ReportScope } from "@/lib/pretrade/own-cost";
import type { SwapToken } from "@/lib/solana/tokens";
import { ExpectedCostSection } from "./expected-cost-section";
import { GuardBadges } from "./guard-badges";
import { GaugeSection } from "./gauge-section";
import { LiquiditySection } from "./liquidity-section";
import { OwnCostSection } from "./own-cost-section";
import { PreTradeSkeleton } from "./pre-trade-skeleton";

type PreTradePanelProps = {
  /** The quote the card would sign, or null while a new one loads or when there is none. */
  quote: JupiterQuote | null;
  /** True while a quote is loading: the panel then keeps the last one, dimmed, instead of flashing away. */
  quoteLoading: boolean;
  sellToken: SwapToken;
  buyToken: SwapToken;
  /** The connected wallet's address, or null. */
  wallet: string | null;
  /** Addresses of the quote assets, from the server: the report counts a swap under its other side. */
  quoteAssets: readonly string[];
  reportScope: ReportScope;
};

/** What the trade will cost, shown before the wallet signs. */
export function PreTradePanel({
  quote,
  quoteLoading,
  sellToken,
  buyToken,
  wallet,
  quoteAssets,
  reportScope,
}: PreTradePanelProps) {
  const [lastQuote, setLastQuote] = useState<JupiterQuote | null>(quote);
  if (quote !== null && quote !== lastQuote) setLastQuote(quote);
  const candidate = quote ?? (quoteLoading ? lastQuote : null);
  // A kept quote of another token pair would be priced with the new pair's prices.
  const shown = candidate?.inputMint === sellToken.mint && candidate.outputMint === buyToken.mint ? candidate : null;
  const preTrade = usePreTrade({ quote: shown, sellToken, buyToken, wallet, quoteAssets, reportScope });
  if (shown === null) return quoteLoading ? <PreTradeSkeleton /> : null;
  return (
    <div
      className={`flex flex-col gap-3 rounded-inset border border-app-hairline p-2.5 ${quote === null ? "opacity-60" : ""}`}
      aria-busy={quote === null}
    >
      <GuardBadges cost={preTrade.cost} liquidity={preTrade.liquidity} />
      <ExpectedCostSection
        prices={preTrade.prices}
        cost={preTrade.cost}
        sellToken={sellToken}
        buyToken={buyToken}
        quoteAssets={quoteAssets}
      />
      <LiquiditySection pool={preTrade.pool} liquidity={preTrade.liquidity} buyToken={buyToken} />
      <OwnCostSection own={preTrade.own} buyToken={buyToken} />
      <GaugeSection gauge={preTrade.gauge} buyToken={buyToken} />
      <CoingeckoAttribution subject="Prices, pool liquidity and minute candles" />
    </div>
  );
}
