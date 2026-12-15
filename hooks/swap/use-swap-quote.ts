"use client";

import { useCallback, useEffect, useState } from "react";
import type { JupiterQuote } from "@/lib/jupiter/schema";
import type { Provenance } from "@/lib/shared/provenance";
import type { NetworkFeeEstimate } from "@/lib/swap/quote/fee-estimate-schema";
import { loadQuote, QUOTE_FAILED, quoteQuery } from "@/lib/swap/quote/load-quote";
import type { SwapForm } from "@/lib/swap/quote/quote-guard";

/**
 * `fetchedAt` is the client clock when the response arrived: the quote's validity counts from it, so a browser clock that
 * is off cannot make an old quote look fresh. `provenance` is the server's read time and source, shown next to the quote.
 */
type ReadyQuote = {
  status: "ready";
  quote: JupiterQuote;
  provenance: Provenance;
  networkFee: NetworkFeeEstimate;
  fetchedAt: number;
};
type FailedQuote = { status: "error"; message: string };

export type QuoteState = { status: "idle" } | { status: "loading" } | ReadyQuote | { status: "expired" } | FailedQuote;

type Result = ReadyQuote | FailedQuote;
type Settled = { key: string; nonce: number; result: Result };

const QUOTE_DEBOUNCE_MS = 400;

/**
 * Fetches a quote from our own route when the form changes; the previous request is cancelled. A ready quote
 * turns `expired` after `maxAgeMs`, and `refresh` asks for a new one for the same form.
 */
export function useSwapQuote(form: SwapForm, maxAgeMs: number): { state: QuoteState; refresh: () => void } {
  const { inputMint, outputMint, amount, slippageBps } = form;
  const [settled, setSettled] = useState<Settled | null>(null);
  const [expiredFetchedAt, setExpiredFetchedAt] = useState<number | null>(null);
  const [nonce, setNonce] = useState(0);
  const key = amount === null ? null : quoteQuery({ inputMint, outputMint, amount, slippageBps });

  useEffect(() => {
    if (amount === null || key === null) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      loadQuote({ inputMint, outputMint, amount, slippageBps }, controller.signal)
        .then(({ quote, provenance, networkFee }) =>
          setSettled({ key, nonce, result: { status: "ready", quote, provenance, networkFee, fetchedAt: Date.now() } }),
        )
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          const message = error instanceof Error ? error.message : QUOTE_FAILED;
          setSettled({ key, nonce, result: { status: "error", message } });
        });
    }, QUOTE_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [key, nonce, inputMint, outputMint, amount, slippageBps]);

  // The timer makes the card render at the moment of expiry; the card also checks the age when Swap is clicked.
  useEffect(() => {
    if (settled?.result.status !== "ready") return;
    const { fetchedAt } = settled.result;
    const timer = setTimeout(() => setExpiredFetchedAt(fetchedAt), Math.max(0, fetchedAt + maxAgeMs - Date.now()));
    return () => clearTimeout(timer);
  }, [settled, maxAgeMs]);

  const refresh = useCallback(() => setNonce((current) => current + 1), []);

  if (key === null) return { state: { status: "idle" }, refresh };
  if (settled?.key !== key || settled.nonce !== nonce) return { state: { status: "loading" }, refresh };
  if (settled.result.status === "ready" && settled.result.fetchedAt === expiredFetchedAt) {
    return { state: { status: "expired" }, refresh };
  }
  return { state: settled.result, refresh };
}
