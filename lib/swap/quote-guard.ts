import type { JupiterQuote } from "@/lib/jupiter/schema";

/** What the form asks for. A quote is signed only when it answers exactly this. */
export type SwapForm = {
  inputMint: string;
  outputMint: string;
  /** Integer base units of the sell token, or null when the amount is empty or invalid. */
  amount: string | null;
  /** Null is Auto. */
  slippageBps: number | null;
};

export function quoteMatchesForm(quote: JupiterQuote, form: SwapForm): boolean {
  return (
    form.amount !== null &&
    quote.inputMint === form.inputMint &&
    quote.outputMint === form.outputMint &&
    quote.inAmount === form.amount &&
    (form.slippageBps === null || quote.slippageBps === form.slippageBps)
  );
}

export function isQuoteFresh(fetchedAt: number, now: number, maxAgeMs: number): boolean {
  return now - fetchedAt < maxAgeMs;
}
