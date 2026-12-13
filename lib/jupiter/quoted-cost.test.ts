import { describe, expect, it } from "vitest";
import { parseDecimal } from "@/lib/money";
import { referenceAmount, roundTripShares, sizeCostBps, sizeImpact } from "./quoted-cost";

describe("sizeCostBps", () => {
  it.each([
    // Live, 13 December 2026: $1,000 of USDC for JUP against $1 of USDC for JUP. Jupiter's own priceImpactPct said 15.5 bps.
    [
      "a $1,000 JUP buy",
      { inAmount: "1000000000", outAmount: "4790831350" },
      { inAmount: "1000000", outAmount: "4798215" },
      15.389,
    ],
    ["the same rate at both sizes", { inAmount: "1000", outAmount: "2000" }, { inAmount: "1", outAmount: "2" }, 0],
    ["a size that loses 1%", { inAmount: "1000", outAmount: "1980" }, { inAmount: "10", outAmount: "20" }, 100],
    [
      "a size with a better rate, which costs nothing",
      { inAmount: "1000", outAmount: "2010" },
      { inAmount: "1", outAmount: "2" },
      0,
    ],
  ])("measures %s", (_name, size, reference, bps) => {
    expect(Number(sizeCostBps(size, reference))).toBeCloseTo(bps, 2);
  });

  it("refuses a reference that pays out nothing", () => {
    expect(() => sizeImpact({ inAmount: "1", outAmount: "1" }, { inAmount: "1", outAmount: "0" })).toThrow(RangeError);
  });
});

describe("referenceAmount", () => {
  it.each([
    ["$1 of a $1,000 USDC input", "1000000000", "1000", "1", "1000000"],
    ["$1 of 4,790.83 JUP bought for $1,000, two digits kept", "4790831350", "1000", "1", "4700000"],
    ["$1 of $997.57 of USDC, the same as for $1,000", "997566141", "1000", "1", "990000"],
    ["the same request when the price moves a little", "1000000000", "57.4", "1", "17000000"],
    ["at least one base unit", "500", "1000", "1", "1"],
  ])("takes %s", (_name, amount, sizeUsd, referenceUsd, expected) => {
    expect(referenceAmount(amount, sizeUsd, referenceUsd)).toBe(expected);
  });
});

describe("roundTripShares", () => {
  const bps = (share: string) => Number((Number(share) * 1e4).toFixed(2));
  it.each([
    [
      // Buy 1,000.48 USDC of JUP for 4,935.75 JUP and sell it straight back for 998.472 USDC: 20.07 bps, all of it
      // the route's fee and spread when neither swap moves its price against a $1 quote.
      "the route's fee a $1 reference also pays",
      {
        size: { inAmount: "1000480000", outAmount: "4935750000" },
        reference: { inAmount: "1000000", outAmount: "4933370" },
      },
      {
        size: { inAmount: "4935750000", outAmount: "998472000" },
        reference: { inAmount: "4900000", outAmount: "991240" },
      },
      { total: 20.07, route: 20.07, entry: 10.04, exit: 10.04 },
    ],
    [
      "each swap's impact plus half the rest",
      {
        size: { inAmount: "1000000000", outAmount: "4950000000" },
        reference: { inAmount: "1000000", outAmount: "5000000" },
      },
      {
        size: { inAmount: "4950000000", outAmount: "965000000" },
        reference: { inAmount: "5000000", outAmount: "980000" },
      },
      { total: 350, route: 196.4, entry: 198.2, exit: 151.8 },
    ],
    [
      "impacts larger than the round trip, scaled down to it",
      {
        size: { inAmount: "1000000000", outAmount: "4900000000" },
        reference: { inAmount: "1000000", outAmount: "5000000" },
      },
      {
        size: { inAmount: "4900000000", outAmount: "990000000" },
        reference: { inAmount: "4900000", outAmount: "1030000" },
      },
      { total: 100, route: 0, entry: 33.99, exit: 66.01 },
    ],
  ])("measures %s", (_name, entry, exit, expected) => {
    const trip = roundTripShares(entry, exit);
    expect({ total: bps(trip.total), route: bps(trip.route), entry: bps(trip.entry), exit: bps(trip.exit) }).toEqual(
      expected,
    );
    expect(parseDecimal(trip.entry).plus(parseDecimal(trip.exit)).toFixed(12)).toBe(
      parseDecimal(trip.total).toFixed(12),
    );
  });
});
