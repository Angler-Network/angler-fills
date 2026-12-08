"use client";

import { useEffect, useState } from "react";
import { quoteSchema, type JupiterQuote } from "@/lib/jupiter/schema";

export type QuoteState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; quote: JupiterQuote }
  | { status: "error"; message: string };

export type QuoteInput = {
  inputMint: string;
  outputMint: string;
  /** Integer base units, or null while the amount is empty or invalid. */
  amount: string | null;
  /** Null is Auto. */
  slippageBps: number | null;
};

const QUOTE_DEBOUNCE_MS = 400;

function quoteQuery({ inputMint, outputMint, amount, slippageBps }: QuoteInput & { amount: string }): string {
  const params = new URLSearchParams({ inputMint, outputMint, amount });
  if (slippageBps !== null) params.set("slippageBps", String(slippageBps));
  return params.toString();
}

async function loadQuote(input: QuoteInput & { amount: string }, signal: AbortSignal): Promise<JupiterQuote> {
  const response = await fetch(`/api/swap/quote?${quoteQuery(input)}`, { signal });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      typeof body === "object" && body !== null && "error" in body ? String(body.error) : "Could not get a quote.";
    throw new Error(message);
  }
  return quoteSchema.parse(body);
}

type Settled = { key: string; result: { status: "ready"; quote: JupiterQuote } | { status: "error"; message: string } };

/** Fetches a quote from our own route when the input changes; the previous request is cancelled. */
export function useSwapQuote(input: QuoteInput): QuoteState {
  const { inputMint, outputMint, amount, slippageBps } = input;
  const [settled, setSettled] = useState<Settled | null>(null);
  const key = amount === null ? null : quoteQuery({ inputMint, outputMint, amount, slippageBps });

  useEffect(() => {
    if (amount === null || key === null) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      loadQuote({ inputMint, outputMint, amount, slippageBps }, controller.signal)
        .then((quote) => setSettled({ key, result: { status: "ready", quote } }))
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          const message = error instanceof Error ? error.message : "Could not get a quote.";
          setSettled({ key, result: { status: "error", message } });
        });
    }, QUOTE_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [key, inputMint, outputMint, amount, slippageBps]);

  if (key === null) return { status: "idle" };
  return settled?.key === key ? settled.result : { status: "loading" };
}
