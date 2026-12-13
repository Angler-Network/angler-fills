import Decimal from "decimal.js";
import { describe, expect, it } from "vitest";
import { inputValueUsd, quotedCost, type QuotedCostInput, referenceInAmount } from "./quoted-cost";

const FEE_LAMPORTS = 5000;

/** A quote of `inAmount` paying `outAmount`, with a 0.5% slippage limit. */
const quote = (inAmount: string, outAmount: string) => ({
  inAmount,
  outAmount,
  otherAmountThreshold: new Decimal(outAmount).times("0.995").floor().toFixed(),
  priceImpactPct: "-0.0004",
});

const input = (overrides: Partial<QuotedCostInput>): QuotedCostInput => ({
  // 1 SOL for 294 JUP at size; 0.02 SOL for 6 JUP at the reference: 300 JUP per SOL.
  quote: quote("1000000000", "294000000"),
  reference: { inAmount: "20000000", outAmount: "6000000" },
  valueInUsd: "57",
  solPriceUsd: "57",
  networkFeeLamports: FEE_LAMPORTS,
  ...overrides,
});

describe("quotedCost", () => {
  it.each([
    {
      name: "a size that gets a worse rate than the reference pays the difference, plus the fee",
      overrides: {},
      // 1 - 294 / 300 = 0.02: 200 bps of $57 is $1.14, plus 5000 lamports at $57 ($0.000285).
      expected: { sizeBps: "200", sizeUsd: "1.14", totalUsd: "1.140285", totalBps: "200.05" },
    },
    {
      name: "a size that gets a better rate than the reference costs only the fee",
      overrides: { quote: quote("1000000000", "310000000") },
      expected: { sizeBps: "0", sizeUsd: "0", totalUsd: "0.000285", totalBps: "0.05" },
    },
    {
      name: "without a USD value the share is the cost, and nothing is in dollars",
      overrides: { valueInUsd: null },
      expected: { sizeBps: "200", sizeUsd: null, totalUsd: null, totalBps: "200" },
    },
    {
      name: "without a SOL price the fee is left out",
      overrides: { solPriceUsd: null },
      expected: { sizeBps: "200", sizeUsd: "1.14", totalUsd: "1.14", totalBps: "200" },
    },
  ])("$name", ({ overrides, expected }) => {
    expect(quotedCost(input(overrides)).expected).toEqual(expected);
  });

  it("measures the worst case at the minimum the slippage limit pays out", () => {
    // 1 - 292.53 / 300 = 0.0249: the 0.5% limit on top of the 2% size cost.
    expect(quotedCost(input({})).worstCase.sizeBps).toBe("249");
  });

  it("does not move with the pool price of a stablecoin: USDC at 1.00114 gives the cost of USDC at 1", () => {
    // 1,000 USDC for 4,950 JUP at size, 1 USDC for 5 JUP at the reference: 100 bps either way.
    const usdc = (price: string) =>
      quotedCost(
        input({
          quote: quote("1000000000", "4950000000"),
          reference: { inAmount: "1000000", outAmount: "5000000" },
          valueInUsd: inputValueUsd("1000000000", 6, price),
          networkFeeLamports: 0,
        }),
      ).expected;
    expect(usdc("1.00114")).toMatchObject({ sizeBps: "100", totalBps: "100" });
    expect(usdc("1")).toMatchObject({ sizeBps: "100", totalBps: "100", totalUsd: "10" });
  });
});

describe("referenceInAmount", () => {
  it.each([
    {
      name: "about one dollar of a $57 trade, two digits kept",
      amount: "1000000000",
      value: "57",
      expected: "17000000",
    },
    {
      name: "the same request when the price moves a little",
      amount: "1000000000",
      value: "57.4",
      expected: "17000000",
    },
    { name: "at least one base unit", amount: "3", value: "500", expected: "1" },
  ])("$name", ({ amount, value, expected }) => {
    expect(referenceInAmount(amount, value, "1")).toBe(expected);
  });
});
