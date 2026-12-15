"use client";

import { useSwapCardState } from "@/hooks/swap/use-swap-card-state";
import type { CostLevels } from "@/lib/pretrade/cost-level";
import type { ReportScope } from "@/lib/pretrade/own-cost";
import type { SwapToken } from "@/lib/solana/tokens";
import { balanceViewOf, PayField } from "./pay-field";
import { PayTokenControl } from "./pay-token-control";
import { PreTradePanel } from "./pre-trade/pre-trade-panel";
import { QuoteBlock } from "./quote-block";
import { SlippageSettings } from "./slippage-settings";
import { ReceiveLine } from "./receive-line";
import { SwapResult } from "./swap-result";
import { TradeDirection } from "./trade-direction";
import { Notice } from "@/components/ui/notice";
import { Card } from "@/components/ui/card";

type SwapCardProps = {
  /** The token the card is about: bought with SOL or USDC, or sold for one of them. */
  token: SwapToken;
  /** SOL and USDC, from the server's configuration: what the token is bought with or sold for. */
  sellTokens: readonly SwapToken[];
  /** Quotes still load in demo mode; only signing and sending is off. */
  demoMode: boolean;
  /** A loaded quote cannot be signed after this age. */
  quoteMaxAgeSeconds: number;
  /** Addresses of the quote assets (stablecoins, SOL), from the server's configuration. */
  quoteAssets: readonly string[];
  /** Which wallets have an execution report: the card reads the wallet's past cost only where one can exist. */
  reportScope: ReportScope;
  /** The cost levels of the cost strip, from the server's configuration. */
  costLevels: CostLevels;
  /** The size of the reference quote the cost is measured against, in USD, from the server's configuration. */
  quoteReferenceUsd: string;
  /** The mint of SOL and the lamports of it that a sale keeps in the wallet for fees, from the server's configuration. */
  solReserve: { mint: string; lamports: number };
};

export function SwapCard({
  token,
  sellTokens,
  demoMode,
  quoteMaxAgeSeconds,
  quoteAssets,
  reportScope,
  costLevels,
  quoteReferenceUsd,
  solReserve,
}: SwapCardProps) {
  const card = useSwapCardState({ token, sellTokens, demoMode, quoteMaxAgeSeconds, solReserve });
  if (card === null) return null;
  const { amount, quote, quoteState, quoteNeedsAttention, receiveToken, busy } = card;

  const balanceView = balanceViewOf(card.address, card.balance, card.holding, card.payToken.symbol, card.changeAmount);
  const quoteBlock = (
    <QuoteBlock
      state={quoteState}
      quote={quote}
      buyToken={receiveToken}
      auto={card.slippageBps === null}
      maxAgeSeconds={quoteMaxAgeSeconds}
    />
  );
  const tokenControl = (
    <PayTokenControl
      direction={card.direction}
      counters={card.counters}
      payToken={card.payToken}
      disabled={busy}
      onCounterChange={card.changeCounter}
    />
  );
  return (
    <Card label="Swap" title="Swap" className="w-full">
      <div className="flex flex-col gap-1.5">
        <PayField
          amountText={card.amountText}
          disabled={busy}
          onAmountChange={card.changeAmount}
          tokenControl={tokenControl}
          balance={balanceView}
        />
        <TradeDirection
          direction={card.direction}
          token={token}
          counters={card.counters}
          counter={card.counter}
          disabled={busy}
          onFlip={card.flip}
          onCounterChange={card.changeCounter}
        />
      </div>

      {card.amountText !== "" && amount === null && (
        <Notice tone="error" size="caption" announce={false}>
          Enter an amount above zero.
        </Notice>
      )}
      {quote !== null && <ReceiveLine quote={quote} buyToken={receiveToken} at={card.quoteReadAt} />}
      {amount !== null && quoteState.status !== "idle" && quoteNeedsAttention && quoteBlock}
      <PreTradePanel
        quote={quote}
        networkFee={card.networkFee}
        quoteLoading={amount !== null && quoteState.status === "loading"}
        sellToken={card.payToken}
        buyToken={receiveToken}
        token={token}
        wallet={card.address}
        quoteAssets={quoteAssets}
        reportScope={reportScope}
        costLevels={costLevels}
        quoteReferenceUsd={quoteReferenceUsd}
        action={card.action}
        quoteDetails={
          <>
            {amount !== null && quoteState.status !== "idle" && !quoteNeedsAttention && quoteBlock}
            <SlippageSettings disabled={busy} value={card.slippageBps} onChange={card.changeSlippage} />
          </>
        }
      />
      <SwapResult state={card.submitState} />
    </Card>
  );
}
