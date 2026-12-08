import { CoingeckoAttribution } from "@/components/attribution/coingecko-attribution";
import { usePreTrade } from "@/hooks/use-pre-trade";
import type { JupiterQuote } from "@/lib/jupiter/schema";
import type { SwapToken } from "@/lib/solana/tokens";
import { ExpectedCostSection } from "./expected-cost-section";
import { LiquiditySection } from "./liquidity-section";
import { OwnCostSection } from "./own-cost-section";

type PreTradePanelProps = {
  /** The quote the card would sign. Without one the panel shows nothing and reads nothing. */
  quote: JupiterQuote | null;
  sellToken: SwapToken;
  buyToken: SwapToken;
  /** The connected wallet's address, or null. */
  wallet: string | null;
};

/** What the trade will cost, shown before the wallet signs. */
export function PreTradePanel({ quote, sellToken, buyToken, wallet }: PreTradePanelProps) {
  const preTrade = usePreTrade({ quote, sellToken, buyToken, wallet });
  if (quote === null) return null;
  return (
    <div className="flex flex-col gap-3 rounded-inset border border-app-hairline p-2.5">
      <ExpectedCostSection prices={preTrade.prices} cost={preTrade.cost} sellToken={sellToken} />
      <LiquiditySection pool={preTrade.pool} liquidity={preTrade.liquidity} buyToken={buyToken} />
      <OwnCostSection own={preTrade.own} buyToken={buyToken} />
      <CoingeckoAttribution subject="Prices and pool liquidity" />
    </div>
  );
}
