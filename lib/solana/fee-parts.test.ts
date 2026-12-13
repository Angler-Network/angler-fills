import { describe, expect, it } from "vitest";
import { feeParts } from "./fee-parts";

describe("feeParts", () => {
  it.each([
    { case: "one signature, no priority fee", fee: 5000n, signatures: 1, base: 5000n, priority: 0n },
    { case: "one signature with a priority fee", fee: 105_000n, signatures: 1, base: 5000n, priority: 100_000n },
    { case: "two signatures (a recorded swap)", fee: 14_452n, signatures: 2, base: 10_000n, priority: 4452n },
    {
      case: "a fee below the base never gives a negative priority",
      fee: 5000n,
      signatures: 2,
      base: 10_000n,
      priority: 0n,
    },
  ])("splits $case", ({ fee, signatures, base, priority }) => {
    expect(feeParts(fee, signatures)).toEqual({ baseLamports: base, priorityLamports: priority });
  });

  it.each([
    { case: "the signature count is unknown", signatures: null },
    { case: "the transaction has no signature", signatures: 0 },
    { case: "the signature count is negative", signatures: -1 },
    { case: "the signature count is not an integer", signatures: 1.5 },
  ])("gives no split when $case", ({ signatures }) => {
    expect(feeParts(14_452n, signatures)).toBeNull();
  });
});
