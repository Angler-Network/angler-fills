import { describe, expect, it } from "vitest";
import { sampleAddress, sampleSignature } from "@/tests/support/solana-samples";
import { roundDecimals } from "./round-decimals";

describe("roundDecimals", () => {
  it.each([
    ["a long cost in bps", "981.5905425424802972684950811207", "981.590542542"],
    ["a long negative move", "-0.538650000000000000123456", "-0.53865"],
    ["a small price", "0.000012345678901234567", "0.0000123456789012"],
    ["a large value, whose integer part is never cut", "1234567890123456.789", "1234567890123457"],
    ["a decimal of twelve digits or fewer, unchanged", "0.998449563724", "0.998449563724"],
    ["trailing zeros within twelve digits, unchanged", "2.50", "2.50"],
    ["an amount in base units", "123456789012345678901234", "123456789012345678901234"],
    ["lamports", "5000", "5000"],
    ["a time", "2026-12-05T10:15:07.5Z", "2026-12-05T10:15:07.5Z"],
    ["a version-like text", "1.2.3", "1.2.3"],
  ])("sends %s as it should read", (_name, sent, read) => {
    expect(roundDecimals({ value: sent })).toEqual({ value: read });
  });

  it("leaves addresses, signatures, numbers and nulls alone, in any depth", () => {
    const address = sampleAddress(1);
    const signature = sampleSignature(1);
    expect(
      roundDecimals({
        rows: [{ pool: address, signature, swaps: 28, thin: null, costBps: "93.5658851082349724355835914" }],
        totals: { roundTripBps: "981.5905425424802972684950811207", share: 0.25 },
      }),
    ).toEqual({
      rows: [{ pool: address, signature, swaps: 28, thin: null, costBps: "93.5658851082" }],
      totals: { roundTripBps: "981.590542542", share: 0.25 },
    });
  });
});
