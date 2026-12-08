"use client";

import { useCallback, useEffect, useState } from "react";
import { quoteSchema, type JupiterQuote } from "@/lib/jupiter/schema";
import { readApiJson } from "@/lib/api/read-json";
import type { SwapForm } from "@/lib/swap/quote-guard";

/** `fetchedAt` is the client clock when the response arrived: a quote carries no time of its own. */
type ReadyQuote = { status: "ready"; quote: JupiterQuote; fetchedAt: number };
type FailedQuote = { status: "error"; message: string };

export type QuoteState = { status: "idle" } | { status: "loading" } | ReadyQuote | { status: "expired" } | FailedQuote;

type Result = ReadyQuote | FailedQuote;
type Settled = { key: string; nonce: number; result: Result };

const QUOTE_DEBOUNCE_MS = 400;
const QUOTE_FAILED = "Could not get a quote.";
const QUOTE_UNREADABLE = "The quote came back in a format this app does not understand.";

function quoteQuery({ inputMint, outputMint, amount, slippageBps }: SwapForm & { amount: string }): string {
  const params = new URLSearchParams({ inputMint, outputMint, amount });
  if (slippageBps !== null) params.set("slippageBps", String(slippageBps));
  return params.toString();
}

export async function loadQuote(form: SwapForm & { amount: string }, signal: AbortSignal): Promise<JupiterQuote> {
  const response = await fetch(`/api/swap/quote?${quoteQuery(form)}`, { signal });
  const parsed = quoteSchema.safeParse(await readApiJson(response, QUOTE_FAILED));
  if (!parsed.success) throw new Error(QUOTE_UNREADABLE);
  return parsed.data;
}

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
        .then((quote) => setSettled({ key, nonce, result: { status: "ready", quote, fetchedAt: Date.now() } }))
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
