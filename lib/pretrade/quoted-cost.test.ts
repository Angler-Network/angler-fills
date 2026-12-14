import Decimal from "decimal.js";
import { describe, expect, it } from "vitest";
import { inputValueUsd, quotedCost, type QuotedCostInput } from "./quoted-cost";

const FEE = { baseLamports: 5000, priorityLamports: 0, lamports: 5000, units: 200000, microLamports: 0 };

/** A quote of `inAmount` paying `outAmount`, with a 0.5% slippage limit. */
const quote = (inAmount: string, outAmount: string) => ({
  inAmount,
  outAmount,
  otherAmountThreshold: new Decimal(outAmount).times("0.995").floor().toFixed(),
  priceImpactPct: "-0.0004",
});

const input = (overrides: Partial<QuotedCostInput>): QuotedCostInput => ({
  // 1 SOL for 294 JUP at size; 0.02 SOL for 6 JUP at $1 (300 per SOL); 6 JUP for 0.019602 SOL the other way
  // (306.1 per SOL): the arrival mid is sqrt(300 x 306.1) = 303.03 JUP per SOL.
  quote: quote("1000000000", "294000000"),
  reference: { inAmount: "20000000", outAmount: "6000000" },
  sellReference: { inAmount: "6000000", outAmount: "19602000" },
  valueInUsd: "57",
  solPriceUsd: "57",
  networkFee: FEE,
  ...overrides,
});

const rounded = (figure: Record<string, string | null>) =>
  Object.fromEntries(
    Object.entries(figure).map(([key, value]) => [key, value === null ? null : Number(Number(value).toFixed(4))]),
  );

describe("quotedCost", () => {
  it.each([
    {
      name: "a size that gets a worse rate than the mid pays its impact and the pool fees and spread, plus the fee",
      overrides: {},
      // All in 1 - 294 / 303.03 = 298 bps of $57: impact 1 - 294 / 300 = 200 bps, and the rest, the pool fees and
      // spread, 98 bps; plus 5000 lamports at $57 ($0.000285, 0.05 bps).
      expected: { totalBps: 298.05, totalUsd: 1.6989, impactBps: 200, spreadBps: 98, networkFeeBps: 0.05 },
    },
    {
      name: "a size that gets a better rate than the mid costs only the fee",
      overrides: { quote: quote("1000000000", "310000000") },
      expected: { totalBps: 0.05, totalUsd: 0.0003, impactBps: 0, spreadBps: 0, networkFeeBps: 0.05 },
    },
    {
      name: "without a USD value the share is the cost, and nothing is in dollars",
      overrides: { valueInUsd: null },
      expected: { totalBps: 298, totalUsd: null, impactBps: 200, spreadBps: 98, networkFeeBps: 0 },
    },
    {
      name: "the priority fee is counted with the base fee",
      overrides: { networkFee: { ...FEE, priorityLamports: 16909, lamports: 21909 } },
      expected: { totalBps: 298.2191, totalUsd: 1.6998, impactBps: 200, spreadBps: 98, networkFeeBps: 0.2191 },
    },
  ])("$name", ({ overrides, expected }) => {
    const figure = quotedCost(input(overrides)).expected;
    expect(rounded(figure)).toEqual(expected);
    // The parts the card lists add up to the total it shows.
    const parts = Number(figure.impactBps) + Number(figure.spreadBps) + Number(figure.networkFeeBps);
    expect(parts).toBeCloseTo(Number(figure.totalBps), 9);
  });

  it("measures the worst case at the minimum the slippage limit pays out", () => {
    // 1 - 292.53 / 303.03: the 0.5% limit on top of the 298 bps.
    expect(Number(quotedCost(input({})).worstCase.totalBps)).toBeCloseTo(346.56, 1);
  });

  it("does not move with the pool price of a stablecoin: USDC at 1.00114 gives the cost of USDC at 1", () => {
    // 1,000 USDC for 4,950 JUP at size, 1 USDC for 5 JUP at $1 and 5 JUP for 1 USDC back: a mid of 5, 100 bps.
    const usdc = (price: string) =>
      quotedCost(
        input({
          quote: quote("1000000000", "4950000000"),
          reference: { inAmount: "1000000", outAmount: "5000000" },
          sellReference: { inAmount: "5000000", outAmount: "1000000" },
          valueInUsd: inputValueUsd("1000000000", 6, price),
          networkFee: { ...FEE, baseLamports: 0, lamports: 0 },
        }),
      ).expected;
    expect(rounded(usdc("1.00114"))).toMatchObject({ totalBps: 100, spreadBps: 0 });
    expect(rounded(usdc("1"))).toMatchObject({ totalBps: 100, totalUsd: 10 });
  });
});
