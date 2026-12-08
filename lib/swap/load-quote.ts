import { getApiJson } from "@/lib/api/read-json";
import { type QuoteAnswer, quoteAnswerSchema } from "@/lib/jupiter/quote-answer";
import type { SwapForm } from "./quote-guard";

export const QUOTE_FAILED = "Could not get a quote.";
const QUOTE_UNREADABLE = "The quote came back in a format this app does not understand.";

export type QuoteQuery = SwapForm & { amount: string };

export function quoteQuery({ inputMint, outputMint, amount, slippageBps }: QuoteQuery): string {
  const params = new URLSearchParams({ inputMint, outputMint, amount });
  if (slippageBps !== null) params.set("slippageBps", String(slippageBps));
  return params.toString();
}

/** One quote from our own route, with where and when it was read, for the swap card and for an armed Headline Order. */
export function loadQuote(form: QuoteQuery, signal: AbortSignal): Promise<QuoteAnswer> {
  return getApiJson(`/api/swap/quote?${quoteQuery(form)}`, quoteAnswerSchema, signal, {
    failed: QUOTE_FAILED,
    unreadable: QUOTE_UNREADABLE,
  });
}
