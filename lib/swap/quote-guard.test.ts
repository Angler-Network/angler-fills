import { describe, expect, it } from "vitest";
import example from "@/tests/support/jupiter-quote.example.json";
import { quoteSchema } from "@/lib/jupiter/schema";
import { isQuoteFresh, quoteMatchesForm, type SwapForm } from "./quote-guard";

const quote = quoteSchema.parse(example);
const form: SwapForm = {
  inputMint: quote.inputMint,
  outputMint: quote.outputMint,
  amount: quote.inAmount,
  slippageBps: null,
};

describe("quoteMatchesForm", () => {
  it("accepts the quote the form asked for, with Auto or the same fixed slippage", () => {
    expect(quoteMatchesForm(quote, form)).toBe(true);
    expect(quoteMatchesForm(quote, { ...form, slippageBps: quote.slippageBps })).toBe(true);
  });

  it("refuses a quote for another amount, slippage, sell token or buy token", () => {
    expect(quoteMatchesForm(quote, { ...form, amount: "1" })).toBe(false);
    expect(quoteMatchesForm(quote, { ...form, amount: null })).toBe(false);
    expect(quoteMatchesForm(quote, { ...form, slippageBps: quote.slippageBps + 1 })).toBe(false);
    expect(quoteMatchesForm(quote, { ...form, inputMint: quote.outputMint })).toBe(false);
    expect(quoteMatchesForm(quote, { ...form, outputMint: quote.inputMint })).toBe(false);
  });
});

describe("isQuoteFresh", () => {
  it("expires a quote at its maximum age", () => {
    expect(isQuoteFresh(1000, 30_999, 30_000)).toBe(true);
    expect(isQuoteFresh(1000, 31_000, 30_000)).toBe(false);
  });
});
