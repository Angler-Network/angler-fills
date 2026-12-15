import { describe, expect, it } from "vitest";
import example from "@/tests/support/jupiter-quote.example.json";
import { quoteSchema } from "@/lib/jupiter/schema";
import { REPORT_SOL, REPORT_USDC } from "@/tests/support/report-env";
import { computeExpectedCost } from "./expected-cost";
import { gapToken, priceGap } from "./price-gap";

/** 1 SOL (100 USD) into USDC; `outAmount` in USDC base units decides the price cost, at 100 USD an USDC unit is 1e-6. */
function costFor(outAmount: string) {
  const quote = quoteSchema.parse({
    ...example,
    inputMint: REPORT_SOL,
    outputMint: REPORT_USDC,
    inAmount: "1000000000",
    outAmount,
    otherAmountThreshold: outAmount,
    routePlan: [],
  });
  const cost = computeExpectedCost({
    quote,
    input: { decimals: 9, priceUsd: "100" },
    output: { decimals: 6, priceUsd: "1" },
    solPriceUsd: "100",
    networkFeeLamports: 5000,
  });
  if (cost.status !== "priced") throw new Error("priced");
  return cost;
}

describe("priceGap", () => {
  it.each([
    ["a fill 0.5 USD better than the price, 50 bps", "100500000", { kind: "better", bps: "50" }],
    ["a fill 0.05 bps better", "100005000", { kind: "better", bps: "0.5" }],
    ["a fill under 0.01 bps better is the same price", "100000050", { kind: "same" }],
    ["a price cost of exactly zero", "100000000", null],
    ["a fill that costs money", "99000000", null],
  ])("is %s", (_name, outAmount, expected) => {
    expect(priceGap(costFor(outAmount))).toEqual(expected);
  });
});

describe("gapToken", () => {
  const sol = { mint: REPORT_SOL, symbol: "SOL" };
  const usdc = { mint: REPORT_USDC, symbol: "USDC" };
  const jup = { mint: "JUP", symbol: "JUP" };
  const quotes = [REPORT_SOL, REPORT_USDC];
  it.each([
    ["a buy: the bought token", usdc, jup, "JUP"],
    ["a sell: the sold token", jup, usdc, "JUP"],
    ["two quote assets: the bought one", sol, usdc, "USDC"],
    ["two tokens that are no quote asset: the bought one", jup, { mint: "BONK", symbol: "BONK" }, "BONK"],
  ])("is %s", (_name, sell, buy, symbol) => {
    expect(gapToken(sell, buy, quotes).symbol).toBe(symbol);
  });
});
