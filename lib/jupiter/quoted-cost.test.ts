import { describe, expect, it } from "vitest";
import { parseDecimal } from "@/lib/shared/money";
import { midRate, referenceAmount, roundTripShares, sizeCostBps, sizeImpact, swapShares } from "./quoted-cost";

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
      // Against the arrival mid each swap pays about half of the 20.07 bps direct round trip.
      { total: 20.08, route: 20.08, entry: 10.03, exit: 10.05 },
    ],
    [
      "each swap's impact plus its side of the spread",
      {
        size: { inAmount: "1000000000", outAmount: "4950000000" },
        reference: { inAmount: "1000000", outAmount: "5000000" },
      },
      {
        size: { inAmount: "4950000000", outAmount: "965000000" },
        reference: { inAmount: "5000000", outAmount: "980000" },
      },
      { total: 353.06, route: 199.47, entry: 199.5, exit: 153.56 },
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

describe("midRate and swapShares", () => {
  // Live, 14 December 2026, 21:06 UTC: 1 USDC buys 5.225575 JUP; 5.2 JUP sell for 0.994677 USDC.
  const buy = { inAmount: "1000000", outAmount: "5225575" };
  const sell = { inAmount: "5200000", outAmount: "994677" };

  it("puts the mid between the two $1 rates, at the pool's price", () => {
    // The pool's own price then, from its sqrt price on chain, was 5.2257 JUP per USDC (0.191363 USDC per JUP).
    // Coingecko priced the same pool at 0.190027 USDC per JUP, 70 bps lower.
    expect(midRate(buy, sell).toNumber()).toBeCloseTo(5.2267, 4);
  });

  it.each([
    ["the $1 swap itself pays only the pool fee and half the spread", buy, { total: 2.15, impact: 0, spread: 2.15 }],
    [
      "$3 pays its impact on top",
      { inAmount: "3000000", outAmount: "15621900" },
      { total: 37.12, impact: 34.97, spread: 2.15 },
    ],
    [
      "a rate above the mid costs nothing, never less",
      { inAmount: "1000000", outAmount: "5300000" },
      { total: 0, impact: 0, spread: 0 },
    ],
  ])("%s", (_name, size, expected) => {
    const shares = swapShares(size, buy, sell);
    const bps = (share: string) => Number((Number(share) * 1e4).toFixed(2));
    expect({ total: bps(shares.total), impact: bps(shares.impact), spread: bps(shares.spread) }).toEqual(expected);
    expect(Number(shares.impact) + Number(shares.spread)).toBeCloseTo(Number(shares.total), 15);
  });
});
