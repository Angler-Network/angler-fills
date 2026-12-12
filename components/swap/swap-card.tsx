"use client";

import { useState } from "react";
import { useSolanaWallet } from "@/hooks/use-solana-wallet";
import { useSwapQuote } from "@/hooks/use-swap-quote";
import { useSwapSubmit } from "@/hooks/use-swap-submit";
import { toBaseUnits } from "@/lib/base-units";
import type { CostLevels } from "@/lib/pretrade/cost-level";
import type { ReportScope } from "@/lib/pretrade/own-cost";
import type { SwapToken } from "@/lib/solana/tokens";
import { isQuoteFresh, quoteMatchesForm } from "@/lib/swap/quote-guard";
import { MintAddress } from "./mint-address";
import { PreTradePanel } from "./pre-trade-panel";
import { QuoteBlock } from "./quote-block";
import { SlippageSettings } from "./slippage-settings";
import { ReceiveLine } from "./receive-line";
import { SwapResult } from "./swap-result";
import { MS_PER_SECOND } from "@/lib/time";
import { Notice } from "@/components/ui/notice";
import { Card } from "@/components/ui/card";

type SwapCardProps = {
  /** The token to buy. */
  buyToken: SwapToken;
  /** The tokens the user can pay with, from the server's configuration. */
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
};

export function SwapCard({
  buyToken,
  sellTokens,
  demoMode,
  quoteMaxAgeSeconds,
  quoteAssets,
  reportScope,
  costLevels,
}: SwapCardProps) {
  const sellOptions = sellTokens.filter((token) => token.mint !== buyToken.mint);
  const [sellMint, setSellMint] = useState(sellOptions[0]?.mint);
  const [amountText, setAmountText] = useState("");
  const [slippageBps, setSlippageBps] = useState<number | null>(null);
  const { address } = useSolanaWallet();
  const { state: submitState, submit, reset } = useSwapSubmit();

  const sellToken = sellOptions.find((token) => token.mint === sellMint) ?? sellOptions[0];
  const amount = sellToken ? toBaseUnits(amountText, sellToken.decimals) : null;
  const quoteMaxAgeMs = quoteMaxAgeSeconds * MS_PER_SECOND;
  const form = {
    inputMint: sellToken?.mint ?? "",
    outputMint: buyToken.mint,
    amount: sellToken ? amount : null,
    slippageBps,
  };
  const { state: quoteState, refresh: refreshQuote } = useSwapQuote(form, quoteMaxAgeMs);

  if (!sellToken) return null;

  // A quote that no longer matches the form must not be signed: the effect that refetches runs after the render.
  const quote = quoteState.status === "ready" && quoteMatchesForm(quoteState.quote, form) ? quoteState.quote : null;

  const note = demoMode
    ? "Swapping is disabled in demo mode. Quotes are live."
    : !address
      ? "Connect a wallet to swap."
      : null;
  const busy = submitState.status === "signing";
  const expired = quoteState.status === "expired";

  async function handleSwap() {
    if (quoteState.status !== "ready" || !quote) return;
    if (!isQuoteFresh(quoteState.fetchedAt, Date.now(), quoteMaxAgeMs)) {
      refreshQuote();
      return;
    }
    // One quote, one swap: after a send the form is emptied and the loaded quote is dropped, so a second click has nothing to sign.
    if (await submit(quote)) {
      setAmountText("");
      refreshQuote();
    }
  }

  const quoteReadAt = quoteState.status === "ready" ? quoteState.fetchedAt : 0;
  // A quote that failed or aged out says so above the button; a loaded one is a row under Details.
  const quoteNeedsAttention = quoteState.status === "error" || quoteState.status === "expired";
  const quoteBlock = (
    <QuoteBlock
      state={quoteState}
      quote={quote}
      buyToken={buyToken}
      auto={slippageBps === null}
      maxAgeSeconds={quoteMaxAgeSeconds}
    />
  );
  const slippage = (
    <SlippageSettings
      disabled={busy}
      value={slippageBps}
      onChange={(bps) => {
        setSlippageBps(bps);
        reset();
      }}
    />
  );
  return (
    <Card label="Swap" title="Swap" className="w-full max-w-md">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="swap-amount" className="text-caption text-app-muted">
          You pay
        </label>
        <div className="flex items-center gap-2 accent-focus-box rounded-inset border border-app-field-border bg-app-field p-2">
          <input
            id="swap-amount"
            inputMode="decimal"
            placeholder="0.0"
            autoComplete="off"
            disabled={busy}
            value={amountText}
            onChange={(event) => {
              setAmountText(event.target.value.replace(/[^0-9.]/g, ""));
              reset();
            }}
            className="min-w-0 flex-1 bg-transparent text-metric tabular-nums text-app-ink outline-hidden placeholder:text-app-faint"
          />
          <select
            aria-label="Token to sell"
            disabled={busy}
            value={sellToken.mint}
            onChange={(event) => {
              setSellMint(event.target.value);
              reset();
            }}
            className="h-8 rounded-control bg-app-chip px-2 text-body text-app-ink"
          >
            {sellOptions.map((token) => (
              <option key={token.mint} value={token.mint}>
                {token.symbol}
              </option>
            ))}
          </select>
        </div>
        <p className="text-caption text-app-muted">
          You buy <span className="font-semibold text-app-ink">{buyToken.symbol}</span>
        </p>
        <MintAddress mint={buyToken.mint} />
      </div>

      {amountText !== "" && amount === null && (
        <Notice tone="error" size="caption" announce={false}>
          Enter an amount above zero.
        </Notice>
      )}
      {quote !== null && <ReceiveLine quote={quote} buyToken={buyToken} at={quoteReadAt} />}
      {amount !== null && quoteState.status !== "idle" && quoteNeedsAttention && quoteBlock}
      <PreTradePanel
        quote={quote}
        quoteLoading={amount !== null && quoteState.status === "loading"}
        sellToken={sellToken}
        buyToken={buyToken}
        wallet={address}
        quoteAssets={quoteAssets}
        reportScope={reportScope}
        costLevels={costLevels}
        action={{
          busy,
          expired,
          disabled: expired ? busy : demoMode || !address || !quote || busy,
          sticky: quote !== null,
          note,
          onClick: () => (expired ? refreshQuote() : void handleSwap()),
        }}
        quoteDetails={
          <>
            {amount !== null && quoteState.status !== "idle" && !quoteNeedsAttention && quoteBlock}
            {slippage}
          </>
        }
      />
      <SwapResult state={submitState} />
    </Card>
  );
}
