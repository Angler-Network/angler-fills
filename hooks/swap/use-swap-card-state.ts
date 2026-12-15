"use client";

import { useState } from "react";
import type { Direction } from "@/components/swap/trade-direction";
import { useSolanaWallet } from "@/hooks/use-solana-wallet";
import { useSwapQuote } from "@/hooks/swap/use-swap-quote";
import { useSwapSubmit } from "@/hooks/swap/use-swap-submit";
import { useApiQuery } from "@/hooks/use-api-query";
import { balanceAnswerSchema, balanceUrl } from "@/lib/swap/api";
import type { SwapToken } from "@/lib/solana/tokens";
import { shortfallText, typedAmountUnits, type Holding } from "@/lib/swap/balance";
import { isQuoteFresh, quoteMatchesForm } from "@/lib/swap/quote/quote-guard";
import { MS_PER_SECOND } from "@/lib/shared/time";

type SwapCardInputs = {
  token: SwapToken;
  sellTokens: readonly SwapToken[];
  demoMode: boolean;
  quoteMaxAgeSeconds: number;
  solReserve: { mint: string; lamports: number };
};

/** The swap card's form, its balance, quote and send, and the handlers that change them. Null when there is nothing to pay with. */
export function useSwapCardState({ token, sellTokens, demoMode, quoteMaxAgeSeconds, solReserve }: SwapCardInputs) {
  const counters = sellTokens.filter((option) => option.mint !== token.mint);
  const [direction, setDirection] = useState<Direction>("buy");
  const [counterMint, setCounterMint] = useState(counters[0]?.mint);
  const [amountText, setAmountText] = useState("");
  const [slippageBps, setSlippageBps] = useState<number | null>(null);
  const [balanceReads, setBalanceReads] = useState(0);
  // A scaled token's amount is converted with the multiplier of the time the page opened.
  const [openedAtSeconds] = useState(() => Math.floor(Date.now() / MS_PER_SECOND));
  const { address } = useSolanaWallet();
  const { state: submitState, submit, reset } = useSwapSubmit();

  const counter = counters.find((option) => option.mint === counterMint) ?? counters[0];
  const payToken = direction === "buy" ? counter : token;
  const receiveToken = direction === "buy" ? token : counter;
  const balance = useApiQuery(
    address === null ? null : balanceUrl(address, payToken?.mint ?? ""),
    balanceAnswerSchema,
    balanceReads,
  );
  const amount = payToken ? typedAmountUnits(amountText, payToken, openedAtSeconds) : null;
  const quoteMaxAgeMs = quoteMaxAgeSeconds * MS_PER_SECOND;
  const form = {
    inputMint: payToken?.mint ?? "",
    outputMint: receiveToken?.mint ?? "",
    amount: payToken ? amount : null,
    slippageBps,
  };
  const { state: quoteState, refresh: refreshQuote } = useSwapQuote(form, quoteMaxAgeMs);

  if (!counter || !payToken || !receiveToken) return null;

  const holding: Holding | null =
    balance.status === "ready"
      ? {
          token: payToken,
          units: balance.data.amount,
          isNative: payToken.mint === solReserve.mint,
          reserveLamports: solReserve.lamports,
          seconds: openedAtSeconds,
        }
      : null;
  const shortfall = holding && shortfallText(holding, amount);

  function changeAmount(text: string) {
    setAmountText(text);
    reset();
  }

  function changeCounter(mint: string) {
    setCounterMint(mint);
    reset();
  }

  function changeSlippage(bps: number | null) {
    setSlippageBps(bps);
    reset();
  }

  function flip() {
    setDirection(direction === "buy" ? "sell" : "buy");
    changeAmount("");
  }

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
      setBalanceReads((count) => count + 1);
      refreshQuote();
    }
  }

  return {
    counters,
    direction,
    counter,
    payToken,
    receiveToken,
    amountText,
    amount,
    slippageBps,
    address,
    balance,
    holding,
    submitState,
    quoteState,
    quote,
    networkFee: quote !== null && quoteState.status === "ready" ? quoteState.networkFee : null,
    quoteReadAt: quoteState.status === "ready" ? quoteState.fetchedAt : 0,
    // A quote that failed or aged out says so above the button; a loaded one is a row under Details.
    quoteNeedsAttention: quoteState.status === "error" || quoteState.status === "expired",
    busy,
    action: {
      busy,
      expired,
      disabled: shortfall !== null || (expired ? busy : demoMode || !address || !quote || busy),
      sticky: quote !== null,
      note,
      blocked: shortfall,
      onClick: () => (expired ? refreshQuote() : void handleSwap()),
    },
    changeAmount,
    changeCounter,
    changeSlippage,
    flip,
  };
}
