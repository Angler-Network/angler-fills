import { useState, type ReactNode } from "react";
import { CoingeckoAttribution } from "@/components/ui/attribution";
import { usePreTrade } from "@/hooks/swap/use-pre-trade";
import type { JupiterQuote } from "@/lib/jupiter/schema";
import type { NetworkFeeEstimate } from "@/lib/swap/quote/fee-estimate-schema";
import type { CostLevels } from "@/lib/pretrade/cost-level";
import type { ReportScope } from "@/lib/pretrade/own-cost";
import type { SwapToken } from "@/lib/solana/tokens";
import { RoundTripCheck } from "./round-trip-check";
import { CostStrip, swapButtonText, type SwapButtonView } from "./cost-strip";
import { SwapAction, type SwapActionProps } from "./swap-action";
import { ExpectedCostSection } from "./expected-cost-section";
import { GaugeSection, GaugeSummary } from "./gauge-section";
import { GuardBadges } from "./guard-badges";
import { LiquiditySection } from "./liquidity-section";
import { OwnCostLine, OwnCostSection } from "./own-cost-section";
import { PreTradeSkeleton } from "./pre-trade-skeleton";

type PreTradePanelProps = {
  /** The quote the card would sign, or null while a new one loads or when there is none. */
  quote: JupiterQuote | null;
  /** The network fee the swap of `quote` is expected to pay, from the same answer. */
  networkFee: NetworkFeeEstimate | null;
  /** True while a quote is loading: the panel then keeps the last one, dimmed, instead of flashing away. */
  quoteLoading: boolean;
  sellToken: SwapToken;
  buyToken: SwapToken;
  /** The token the card is about, on whichever side of the trade: its pool, news and past cost are shown. */
  token: SwapToken;
  /** The connected wallet's address, or null. */
  wallet: string | null;
  /** Addresses of the quote assets, from the server: the report counts a swap under its other side. */
  quoteAssets: readonly string[];
  reportScope: ReportScope;
  costLevels: CostLevels;
  /** The size of the reference quote the cost is measured against, in USD (`QUOTE_REFERENCE_USD`). */
  quoteReferenceUsd: string;
  /** The swap button, drawn between the cost and the details; the panel gives it the text and the colour the cost asks for. */
  action: Omit<SwapActionProps, "view">;
  /** Quote and slippage: the first rows under Details. */
  quoteDetails: ReactNode;
};

const PLAIN_BUTTON: SwapButtonView = { text: "Swap", danger: false };

function Details({ children }: { children: ReactNode }) {
  return (
    <details className="group rounded-inset border border-app-hairline p-2.5">
      <summary className="cursor-pointer text-caption font-semibold text-app-ink">Details</summary>
      <div className="mt-2 flex flex-col gap-3">{children}</div>
    </details>
  );
}

/** What the trade will cost, shown before the wallet signs: the cost strip and the button first, every row under Details. */
export function PreTradePanel({
  quote,
  networkFee,
  quoteLoading,
  sellToken,
  buyToken,
  token,
  wallet,
  quoteAssets,
  reportScope,
  costLevels,
  quoteReferenceUsd,
  action,
  quoteDetails,
}: PreTradePanelProps) {
  type Quoted = { quote: JupiterQuote; networkFee: NetworkFeeEstimate };
  const current: Quoted | null = quote === null || networkFee === null ? null : { quote, networkFee };
  const [last, setLast] = useState<Quoted | null>(current);
  if (current !== null && current.quote !== last?.quote) setLast(current);
  const candidate = current ?? (quoteLoading ? last : null);
  // A kept quote of another token pair would be priced with the new pair's prices.
  const kept =
    candidate?.quote.inputMint === sellToken.mint && candidate.quote.outputMint === buyToken.mint ? candidate : null;
  const shown = kept?.quote ?? null;
  const preTrade = usePreTrade({
    quote: shown,
    networkFee: kept?.networkFee ?? null,
    sellToken,
    buyToken,
    token,
    wallet,
    quoteAssets,
    reportScope,
    referenceUsd: quoteReferenceUsd,
  });
  if (shown === null) {
    return (
      <>
        {quoteLoading && <PreTradeSkeleton />}
        <SwapAction view={PLAIN_BUTTON} {...action} />
        {quoteDetails}
      </>
    );
  }
  const { cost, liquidity, gauge } = preTrade;
  const priced = cost?.status === "priced";
  return (
    <>
      <div className={`flex flex-col gap-3 ${quote === null ? "opacity-60" : ""}`} aria-busy={quote === null}>
        {priced ? (
          <>
            <CostStrip cost={cost} liquidity={liquidity} levels={costLevels} />
            {cost.valueInUsd !== null && (
              <RoundTripCheck
                key={`${cost.size.inAmount}>${cost.size.outAmount}`}
                swap={{
                  inputMint: shown.inputMint,
                  outputMint: shown.outputMint,
                  size: cost.size,
                  reference: cost.reference,
                  valueInUsd: cost.valueInUsd,
                  networkFeeUsd: cost.networkFee.usd,
                  referenceUsd: quoteReferenceUsd,
                }}
              />
            )}
          </>
        ) : (
          <ExpectedCostSection prices={preTrade.prices} cost={cost} sellToken={sellToken} buyToken={buyToken} />
        )}
        <GaugeSummary gauge={gauge} token={token} />
        <OwnCostLine own={preTrade.own} token={token} />
      </div>
      <SwapAction view={swapButtonText(cost, liquidity, costLevels)} {...action} />
      <Details>
        {quoteDetails}
        <GuardBadges cost={cost} liquidity={liquidity} />
        {priced && (
          <ExpectedCostSection prices={preTrade.prices} cost={cost} sellToken={sellToken} buyToken={buyToken} />
        )}
        <LiquiditySection pool={preTrade.pool} liquidity={liquidity} token={token} />
        <OwnCostSection own={preTrade.own} token={token} />
        <GaugeSection gauge={gauge} token={token} />
        <CoingeckoAttribution subject="Dollar values, pool liquidity and minute candles" />
      </Details>
    </>
  );
}
