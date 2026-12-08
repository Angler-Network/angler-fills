import { readApiJson } from "@/lib/api/read-json";
import { type JupiterQuote, quoteSchema } from "@/lib/jupiter/schema";
import type { SwapForm } from "./quote-guard";

export const QUOTE_FAILED = "Could not get a quote.";
const QUOTE_UNREADABLE = "The quote came back in a format this app does not understand.";

export type QuoteQuery = SwapForm & { amount: string };

export function quoteQuery({ inputMint, outputMint, amount, slippageBps }: QuoteQuery): string {
  const params = new URLSearchParams({ inputMint, outputMint, amount });
  if (slippageBps !== null) params.set("slippageBps", String(slippageBps));
  return params.toString();
}

/** One quote from our own route, for the swap card and for an armed Headline Order. */
export async function loadQuote(form: QuoteQuery, signal: AbortSignal): Promise<JupiterQuote> {
  const response = await fetch(`/api/swap/quote?${quoteQuery(form)}`, { signal });
  const parsed = quoteSchema.safeParse(await readApiJson(response, QUOTE_FAILED));
  if (!parsed.success) throw new Error(QUOTE_UNREADABLE);
  return parsed.data;
}
