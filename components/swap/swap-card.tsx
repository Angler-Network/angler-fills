"use client";

import { useState } from "react";
import { useSolanaWallet } from "@/hooks/use-solana-wallet";
import { useSwapQuote } from "@/hooks/use-swap-quote";
import { useSwapSubmit } from "@/hooks/use-swap-submit";
import { toBaseUnits } from "@/lib/base-units";
import { SELL_TOKENS, type SwapToken } from "@/lib/solana/tokens";
import { QuoteDetails } from "./quote-details";
import { SlippageSettings } from "./slippage-settings";
import { SwapResult } from "./swap-result";

type SwapCardProps = {
  /** The token to buy. The seller pays in SOL or USDC. */
  buyToken: SwapToken;
  /** Quotes still load in demo mode; only signing and sending is off. */
  demoMode: boolean;
};

const primaryButton =
  "h-10 w-full rounded-cta bg-app-brand text-title text-app-on-brand disabled:cursor-not-allowed disabled:opacity-50";

export function SwapCard({ buyToken, demoMode }: SwapCardProps) {
  const sellOptions = SELL_TOKENS.filter((token) => token.mint !== buyToken.mint);
  const [sellMint, setSellMint] = useState(sellOptions[0]?.mint);
  const [amountText, setAmountText] = useState("");
  const [slippageBps, setSlippageBps] = useState<number | null>(null);
  const { address } = useSolanaWallet();
  const { state: submitState, submit, reset } = useSwapSubmit();

  const sellToken = sellOptions.find((token) => token.mint === sellMint) ?? sellOptions[0];
  const amount = sellToken ? toBaseUnits(amountText, sellToken.decimals) : null;
  const quoteState = useSwapQuote({
    inputMint: sellToken?.mint ?? "",
    outputMint: buyToken.mint,
    amount: sellToken ? amount : null,
    slippageBps,
  });

  if (!sellToken) return null;

  // A quote that no longer matches the form must not be signed: the effect that refetches runs after the render.
  const quote =
    quoteState.status === "ready" &&
    quoteState.quote.inputMint === sellToken.mint &&
    quoteState.quote.inAmount === amount &&
    (slippageBps === null || quoteState.quote.slippageBps === slippageBps)
      ? quoteState.quote
      : null;

  const note = demoMode
    ? "Swapping is disabled in demo mode. Quotes are live."
    : !address
      ? "Connect a wallet to swap."
      : null;
  const busy = submitState.status === "signing";

  return (
    <section className="flex w-full max-w-md flex-col gap-3 rounded-card bg-app-card p-4" aria-label="Swap">
      <h2 className="text-title text-app-ink">Swap</h2>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="swap-amount" className="text-label text-app-muted">
          You pay
        </label>
        <div className="flex items-center gap-2 rounded-inset border border-app-field-border bg-app-field p-2">
          <input
            id="swap-amount"
            inputMode="decimal"
            placeholder="0.0"
            autoComplete="off"
            value={amountText}
            onChange={(event) => {
              setAmountText(event.target.value.replace(/[^0-9.]/g, ""));
              reset();
            }}
            className="min-w-0 flex-1 bg-transparent text-metric tabular-nums text-app-ink outline-hidden placeholder:text-app-faint"
          />
          <select
            aria-label="Token to sell"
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
        <p className="text-label text-app-muted">
          You buy <span className="font-semibold text-app-ink">{buyToken.symbol}</span>
        </p>
      </div>

      <SlippageSettings
        value={slippageBps}
        onChange={(bps) => {
          setSlippageBps(bps);
          reset();
        }}
      />

      {amountText !== "" && amount === null && <p className="text-label text-app-down">Enter an amount above zero.</p>}
      {amount !== null && quoteState.status === "loading" && (
        <p className="text-label text-app-muted">Getting a quote…</p>
      )}
      {quoteState.status === "error" && amount !== null && (
        <p role="alert" className="text-label text-app-down">
          {quoteState.message}
        </p>
      )}
      {quote && <QuoteDetails quote={quote} buyToken={buyToken} auto={slippageBps === null} />}

      <button
        type="button"
        className={primaryButton}
        disabled={demoMode || !address || !quote || busy}
        onClick={() => quote && void submit(quote)}
      >
        {busy ? "Confirm in your wallet…" : "Swap"}
      </button>
      {note && <p className="text-label text-app-muted">{note}</p>}
      <SwapResult state={submitState} />
    </section>
  );
}
