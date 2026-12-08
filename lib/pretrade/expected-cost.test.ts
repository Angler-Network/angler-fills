import { describe, expect, it } from "vitest";
import example from "@/lib/jupiter/quote.example.json";
import { quoteSchema } from "@/lib/jupiter/schema";
import { REPORT_SOL, REPORT_USDC } from "@/lib/test/report-env";
import { computeExpectedCost, type ExpectedCostInput } from "./expected-cost";

const SYSTEM_PROGRAM = "11111111111111111111111111111111";
const OTHER_MINT = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB";

function leg(fee?: { amount: string; mint: string }) {
  return {
    swapInfo: { ...example.routePlan[0]?.swapInfo, feeAmount: fee?.amount, feeMint: fee?.mint },
    percent: 100,
    bps: null,
  };
}

/** 1 SOL (100 USD) into USDC with a 1% price impact, so every figure is a round decimal. */
function input(overrides: Partial<ExpectedCostInput> = {}, quoteOverrides: Record<string, unknown> = {}) {
  const quote = quoteSchema.parse({
    ...example,
    inputMint: REPORT_SOL,
    outputMint: REPORT_USDC,
    inAmount: "1000000000",
    priceImpactPct: "0.01",
    routePlan: [leg()],
    ...quoteOverrides,
  });
  return {
    quote,
    input: { decimals: 9, priceUsd: "100" },
    output: { decimals: 6, priceUsd: "1" },
    solPriceUsd: "100",
    networkFeeLamports: 5000,
    ...overrides,
  };
}

describe("computeExpectedCost", () => {
  it("adds price impact and the network fee, and divides by the value in like the report", () => {
    expect(computeExpectedCost(input())).toEqual({
      status: "priced",
      valueInUsd: "100",
      priceImpact: { fraction: "0.01", usd: "1" },
      routeFees: { usd: "0", unpricedLegs: 0 },
      networkFee: { lamports: 5000, usd: "0.0005" },
      totalUsd: "1.0005",
      totalBps: "100.05",
    });
  });

  it("prices a route fee paid in the output token, and counts one it cannot price", () => {
    const quote = {
      routePlan: [
        leg({ amount: "250000", mint: REPORT_USDC }),
        leg({ amount: "42", mint: OTHER_MINT }),
        leg({ amount: "0", mint: SYSTEM_PROGRAM }),
      ],
    };
    const cost = computeExpectedCost(input({}, quote));
    expect(cost).toMatchObject({ routeFees: { usd: "0.25", unpricedLegs: 1 }, totalUsd: "1.2505", totalBps: "125.05" });
  });

  it("counts the same cost for a negative price impact, so a loss is never shown as a gain", () => {
    const positive = computeExpectedCost(input());
    expect(computeExpectedCost(input({}, { priceImpactPct: "-0.01" }))).toEqual(positive);
  });

  it("leaves the network fee out of the total when Coingecko has no SOL price", () => {
    expect(computeExpectedCost(input({ solPriceUsd: null }))).toMatchObject({
      networkFee: { lamports: 5000, usd: null },
      totalUsd: "1",
      totalBps: "100",
    });
  });

  it("has no cost in USD without a positive Coingecko price for the input token", () => {
    for (const priceUsd of [null, "0"]) {
      expect(computeExpectedCost(input({ input: { decimals: 9, priceUsd } }))).toEqual({ status: "no_input_price" });
    }
  });

  it("works on the documented Jupiter quote", () => {
    const cost = computeExpectedCost({
      quote: quoteSchema.parse(example),
      input: { decimals: 9, priceUsd: "59.7094939746357" },
      output: { decimals: 6, priceUsd: "1" },
      solPriceUsd: "59.7094939746357",
      networkFeeLamports: 5000,
    });
    expect(cost).toMatchObject({ status: "priced", valueInUsd: "0.597094939746357", routeFees: { usd: "0" } });
  });
});
