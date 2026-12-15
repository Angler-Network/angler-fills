import { describe, expect, it } from "vitest";
import type { QuoteCheck } from "@/lib/headline/quote-check/quote-check-schema";
import { costMethodText } from "./cost-method-text";

type Quote = QuoteCheck["quote"];
const read = (method: string, sized: object | null) =>
  ({ status: "read", cost: { method }, sized }) as unknown as Quote;

describe("costMethodText", () => {
  it.each([
    [
      "sized quotes name Jupiter at the size and at the reference, not the pool model",
      read("sized_quotes", { referenceUsd: "1" }),
      "The cost is an estimate, not a fill: each swap measured from today's Jupiter quotes of the pair at the size and at $1, plus the network fee, for the entry swap and the exit swap.",
    ],
    [
      "the one-way fallback names the quote against Coingecko's price",
      read("one_way_against_coingecko", null),
      "The cost is an estimate, not a fill: today's Jupiter quote at the size against Coingecko's price, one way and counted again for the exit, plus the network fee, for the entry swap and the exit swap.",
    ],
    [
      "no quote names the pool model",
      { status: "not_read", reason: "Jupiter did not answer." } as unknown as Quote,
      "The cost is an estimate, not a fill: with no quote, the price impact of the size on the pool's liquidity (constant product) plus the network fee, for the entry swap and the exit swap.",
    ],
  ])("%s", (_name, quote, text) => {
    expect(costMethodText(quote)).toBe(text);
  });
});
