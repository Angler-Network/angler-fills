import { describe, expect, it } from "vitest";
import { referenceAmount, sizeCostBps, sizeImpact } from "./quoted-cost";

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
