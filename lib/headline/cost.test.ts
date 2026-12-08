import { describe, expect, it } from "vitest";
import { estimateTradeCost, isAboveLimit } from "./cost";
import { COST_TOTAL_BPS, COST_TOTAL_USD, POOL, RULE } from "./test-helpers";

const FEE = { networkFeeLamports: 5000, solPriceUsd: "200" };

describe("estimateTradeCost", () => {
  it("prices two legs of impact and network fee in exact decimals", () => {
    const cost = estimateTradeCost(RULE, POOL, FEE);
    expect(cost).toMatchObject({
      sizeUsd: "1000",
      poolLiquidityUsd: "1998000",
      liquidityAsOf: "today",
      impactFraction: "0.001",
      impactUsdPerLeg: "1",
      legs: 2,
      totalUsd: COST_TOTAL_USD,
      totalBps: COST_TOTAL_BPS,
      limitBps: "25",
    });
    expect(cost.networkFee).toEqual({ lamports: 5000, usdPerLeg: "0.001", solPriceUsd: "200" });
  });

  it("follows x * y = k with half the reserve on each side", () => {
    // size 100 in 800 of liquidity: side 400, out = 400 x 100 / 500 = 80, impact 20 of 100.
    const cost = estimateTradeCost({ ...RULE, sizeUsd: "100" }, { ...POOL, liquidityUsd: "800" }, FEE);
    expect(cost.impactFraction).toBe("0.2");
    expect(cost.impactUsdPerLeg).toBe("20");
  });

  it("leaves the network fee out and says so without a SOL price", () => {
    const cost = estimateTradeCost(RULE, POOL, { networkFeeLamports: 5000, solPriceUsd: null });
    expect(cost.networkFee).toEqual({ lamports: 5000, usdPerLeg: null, solPriceUsd: null });
    expect(cost.totalUsd).toBe("2");
  });

  it("costs the whole size in a pool with no liquidity", () => {
    const cost = estimateTradeCost(RULE, { ...POOL, liquidityUsd: "0" }, FEE);
    expect(cost.impactFraction).toBe("1");
    expect(isAboveLimit(cost)).toBe(true);
  });

  it("rejects a negative liquidity", () => {
    expect(() => estimateTradeCost(RULE, { ...POOL, liquidityUsd: "-1" }, FEE)).toThrow(/negative/);
  });

  it("compares the total in bps with the limit, equal is allowed", () => {
    expect(isAboveLimit(estimateTradeCost({ ...RULE, maxCostBps: "20.02" }, POOL, FEE))).toBe(false);
    expect(isAboveLimit(estimateTradeCost({ ...RULE, maxCostBps: "20.01" }, POOL, FEE))).toBe(true);
  });
});
