import { describe, expect, it } from "vitest";
import { ladderPlans, ladderRow } from "./size-ladder";

describe("ladderPlans", () => {
  it.each([
    [
      "USDC at par: the size in base units, the reference rounded to two digits",
      { priceUsd: "1", decimals: 6 },
      [
        { sizeUsd: "100", amount: "100000000", referenceAmount: "1000000" },
        { sizeUsd: "1000", amount: "1000000000", referenceAmount: "1000000" },
        { sizeUsd: "5000", amount: "5000000000", referenceAmount: "1000000" },
      ],
    ],
    [
      "USDC above par buys fewer units",
      { priceUsd: "1.25", decimals: 6 },
      [
        { sizeUsd: "100", amount: "80000000", referenceAmount: "800000" },
        { sizeUsd: "1000", amount: "800000000", referenceAmount: "800000" },
        { sizeUsd: "5000", amount: "4000000000", referenceAmount: "800000" },
      ],
    ],
  ])("sizes %s", (_name, input, expected) => {
    expect(ladderPlans(input, "1")).toEqual(expected);
  });
});

describe("ladderRow", () => {
  it.each([
    [
      // $1,000 in, 997.9776 back: 20.22 bps direct; against the arrival mid of the two $1 quotes each swap pays about
      // half, 20.23 together, all of it pool fees and spread. Plus a $0.29 fee per swap on $1,000 (2.9 bps each).
      "the round trip against the mid plus both fees",
      "1000",
      "0.29",
      { roundTrip: 26.03, route: 20.23 },
    ],
    ["no fee without a SOL price", "1000", null, { roundTrip: 20.23, route: 20.23 }],
  ])("prices %s", (_name, sizeUsd, feeUsd, expected) => {
    const row = ladderRow(
      sizeUsd,
      {
        entry: { inAmount: "1000000000", outAmount: "5000000000" },
        entryReference: { inAmount: "1000000", outAmount: "5000000" },
        exit: { inAmount: "5000000000", outAmount: "997977600" },
        exitReference: { inAmount: "5000000", outAmount: "997977" },
      },
      feeUsd,
    );
    expect(Number(Number(row.roundTripBps).toFixed(2))).toBe(expected.roundTrip);
    expect(Number(Number(row.routeBps).toFixed(2))).toBe(expected.route);
  });
});
