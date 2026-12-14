import { describe, expect, it } from "vitest";
import { compareRealized, type ExpectedRecord } from "./expected-record";

/**
 * The live $3 USDC to JUP swap of 14 December 2026 (Jyz3…RcH2): quoted 15.6219 JUP for 3 USDC, received 15.613879 JUP,
 * and paid 21,909 lamports ($0.001238 at SOL $56.49). The arrival mid here is 5.2267 JUP per USDC.
 */
const RECORD: ExpectedRecord = {
  inputMint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  outputMint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
  inAmount: "3000000",
  quotedOutAmount: "15621900",
  midTokens: "5.2267",
  inputDecimals: 6,
  outputDecimals: 6,
  // 1 - (15.6219 / 3) / 5.2267 = 37.1171 bps, plus the counted fee of 21,909 lamports: 4.1254 bps of $3.
  expectedBps: "41.2425",
  expectedFeeLamports: 21909,
  valueInUsd: "3",
  quotedAt: "2026-12-14T20:35:58.000Z",
};
const FEE_USD = "0.00123761002434";

describe("compareRealized", () => {
  it("differs from the expected cost by the landing alone when the fee paid is the fee counted", () => {
    const result = compareRealized(RECORD, {
      soldAmount: "3",
      boughtAmount: "15.613879",
      feeUsd: FEE_USD,
      feeLamports: 21909,
    });
    // 15.6219 quoted, 15.613879 received: (15.6219 - 15.613879) / 3 / 5.2267 = 5.12 bps against the mid.
    expect(Number(result.landingBps)).toBeCloseTo(5.115, 2);
    expect(Number(result.feeBps)).toBeCloseTo(0, 9);
    expect(Number(result.differenceBps)).toBeCloseTo(Number(result.landingBps), 3);
    expect(Number(result.realizedBps)).toBeCloseTo(41.2425 + 5.115, 2);
  });

  it("counts a fee paid above the fee counted in the difference", () => {
    const result = compareRealized(
      // The base fee alone, 5,000 lamports: 0.9415 bps of $3.
      { ...RECORD, expectedFeeLamports: 5000, expectedBps: "38.0586" },
      { soldAmount: "3", boughtAmount: "15.6219", feeUsd: FEE_USD, feeLamports: 21909 },
    );
    // No landing; the priority fee the card did not count, 16,909 lamports, is 3.18 bps of $3.
    expect(Number(result.landingBps)).toBeCloseTo(0, 9);
    expect(Number(result.feeBps)).toBeCloseTo(3.184, 2);
    expect(Number(result.differenceBps)).toBeCloseTo(3.184, 2);
  });
});
