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

/** 1 SOL (100 USD) into 99 USDC, at most 0.5% less within slippage, so every figure is a round decimal. */
function input(overrides: Partial<ExpectedCostInput> = {}, quoteOverrides: Record<string, unknown> = {}) {
  const quote = quoteSchema.parse({
    ...example,
    inputMint: REPORT_SOL,
    outputMint: REPORT_USDC,
    inAmount: "1000000000",
    outAmount: "99000000",
    otherAmountThreshold: "98505000",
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
  it("is value in minus value out plus the network fee, as the report defines a swap's cost", () => {
    expect(computeExpectedCost(input())).toEqual({
      status: "priced",
      valueInUsd: "100",
      networkFee: { lamports: 5000, usd: "0.0005" },
      expected: { valueOutUsd: "99", priceCostUsd: "1", totalUsd: "1.0005", totalBps: "100.05" },
      worstCase: { valueOutUsd: "98.505", priceCostUsd: "1.495", totalUsd: "1.4955", totalBps: "149.55" },
      jupiter: { priceImpact: { fraction: "0.01", usd: "1" }, routeFees: { usd: "0", unpricedLegs: 0 } },
    });
  });

  it("shows Jupiter's route fees as information and never adds them to the total", () => {
    const quote = {
      routePlan: [
        leg({ amount: "250000", mint: REPORT_USDC }),
        leg({ amount: "42", mint: OTHER_MINT }),
        leg({ amount: "0", mint: SYSTEM_PROGRAM }),
      ],
    };
    const cost = computeExpectedCost(input({}, quote));
    expect(cost).toMatchObject({
      expected: { totalUsd: "1.0005", totalBps: "100.05" },
      jupiter: { routeFees: { usd: "0.25", unpricedLegs: 1 } },
    });
  });

  it("shows the magnitude of the price impact for either sign, and does not use it in the total", () => {
    const positive = computeExpectedCost(input());
    expect(computeExpectedCost(input({}, { priceImpactPct: "-0.01" }))).toEqual(positive);
    expect(computeExpectedCost(input({}, { priceImpactPct: "0.5" }))).toMatchObject({
      expected: { totalUsd: "1.0005" },
    });
  });

  it("has a negative price cost when the fill beats the Coingecko prices", () => {
    const cost = computeExpectedCost(input({}, { outAmount: "100500000", otherAmountThreshold: "100000000" }));
    expect(cost).toMatchObject({
      expected: { priceCostUsd: "-0.5", totalUsd: "-0.4995" },
      worstCase: { priceCostUsd: "0", totalUsd: "0.0005" },
    });
  });

  it("leaves the network fee out of both totals when Coingecko has no SOL price", () => {
    expect(computeExpectedCost(input({ solPriceUsd: null }))).toMatchObject({
      networkFee: { lamports: 5000, usd: null },
      expected: { totalUsd: "1", totalBps: "100" },
      worstCase: { totalUsd: "1.495" },
    });
  });

  it("has no cost without a positive Coingecko price for both tokens, and says which is missing", () => {
    expect(computeExpectedCost(input({ input: { decimals: 9, priceUsd: null } }))).toEqual({
      status: "no_price",
      missing: ["input"],
    });
    expect(computeExpectedCost(input({ output: { decimals: 6, priceUsd: "0" } }))).toEqual({
      status: "no_price",
      missing: ["output"],
    });
  });

  it("works on the documented Jupiter quote", () => {
    const cost = computeExpectedCost({
      quote: quoteSchema.parse(example),
      input: { decimals: 9, priceUsd: "59.7094939746357" },
      output: { decimals: 6, priceUsd: "1" },
      solPriceUsd: "59.7094939746357",
      networkFeeLamports: 5000,
    });
    expect(cost).toMatchObject({
      status: "priced",
      valueInUsd: "0.597094939746357",
      expected: { valueOutUsd: "0.59724" },
      worstCase: { valueOutUsd: "0.594254" },
    });
  });
});
