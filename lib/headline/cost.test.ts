import { describe, expect, it } from "vitest";
import { Money } from "@/lib/money";
import { estimateTradeCost, isAboveLimit, legCost, realisedCost } from "./cost";
import { HeadlineInputError } from "./errors";
import { closeTo, COST_TOTAL_BPS, COST_TOTAL_USD, impactUsdFromReserves, POOL, RULE } from "./test-helpers";

const FEE = { networkFeeLamports: 5000, solPriceUsd: "200" };

describe("estimateTradeCost", () => {
  it("prices two legs of impact and network fee in exact decimals", () => {
    const estimate = estimateTradeCost(RULE, POOL, FEE);
    expect(estimate).toMatchObject({
      sizeUsd: "1000",
      poolLiquidityUsd: "1998000",
      liquidityAsOf: "today",
      entry: { sizeUsd: "1000", impactFraction: "0.001", impactUsd: "1" },
      exit: { sizeUsd: "1000", impactFraction: "0.001", impactUsd: "1" },
      totalUsd: COST_TOTAL_USD,
      estimatedCostBps: COST_TOTAL_BPS,
      limitBps: "25",
    });
    expect(estimate.networkFee).toEqual({ lamports: 5000, usdPerLeg: "0.001", solPriceUsd: "200" });
  });

  it("follows x * y = k with half the reserve on each side", () => {
    // size 100 in 800 of liquidity: side 400, out = 400 x 100 / 500 = 80, impact 20 of 100.
    expect(legCost(new Money(100), new Money(800))).toEqual({ sizeUsd: "100", impactFraction: "0.2", impactUsd: "20" });
    expect(impactUsdFromReserves("100", "800")).toBe("20");
  });

  it("leaves the network fee out and says so without a SOL price", () => {
    const estimate = estimateTradeCost(RULE, POOL, { networkFeeLamports: 5000, solPriceUsd: null });
    expect(estimate.networkFee).toEqual({ lamports: 5000, usdPerLeg: null, solPriceUsd: null });
    expect(estimate.totalUsd).toBe("2");
  });

  it("costs the whole size in a pool with no liquidity", () => {
    const estimate = estimateTradeCost(RULE, { ...POOL, liquidityUsd: "0" }, FEE);
    expect(estimate.entry.impactFraction).toBe("1");
    expect(isAboveLimit(estimate)).toBe(true);
  });

  it("compares the estimated bps with the limit, equal is allowed", () => {
    expect(isAboveLimit(estimateTradeCost({ ...RULE, maxCostBps: "20.02" }, POOL, FEE))).toBe(false);
    expect(isAboveLimit(estimateTradeCost({ ...RULE, maxCostBps: "20.01" }, POOL, FEE))).toBe(true);
  });

  it("accepts 0 lamports and a 0 limit", () => {
    const estimate = estimateTradeCost({ ...RULE, maxCostBps: "0" }, POOL, {
      networkFeeLamports: 0,
      solPriceUsd: "200",
    });
    expect(estimate.networkFee.usdPerLeg).toBe("0");
  });

  it.each([
    ["a negative liquidity", RULE, { ...POOL, liquidityUsd: "-1" }, FEE, /pool.liquidityUsd/],
    ["a liquidity that is not a decimal", RULE, { ...POOL, liquidityUsd: "abc" }, FEE, /pool.liquidityUsd/],
    ["a SOL price of 0", RULE, POOL, { ...FEE, solPriceUsd: "0" }, /cost.solPriceUsd/],
    ["a negative SOL price", RULE, POOL, { ...FEE, solPriceUsd: "-150" }, /cost.solPriceUsd/],
    ["a SOL price that is not a decimal", RULE, POOL, { ...FEE, solPriceUsd: "abc" }, /cost.solPriceUsd/],
    ["negative lamports", RULE, POOL, { ...FEE, networkFeeLamports: -1 }, /networkFeeLamports/],
    ["fractional lamports", RULE, POOL, { ...FEE, networkFeeLamports: 0.5 }, /networkFeeLamports/],
    ["a size of 0", { ...RULE, sizeUsd: "0" }, POOL, FEE, /rule.sizeUsd/],
  ])("throws a typed error for %s", (_name, rule, pool, params, message) => {
    const run = () => estimateTradeCost(rule, pool, params);
    expect(run).toThrow(HeadlineInputError);
    expect(run).toThrow(message);
  });
});

describe("realisedCost", () => {
  it("sizes the exit leg at the size the exit sells", () => {
    const estimate = estimateTradeCost(RULE, POOL, FEE);
    const realised = realisedCost(estimate, new Money(2000));
    expect(realised.entry).toEqual(estimate.entry);
    expect(realised.exit.sizeUsd).toBe("2000");
    expect(closeTo(realised.exit.impactUsd, impactUsdFromReserves("2000", POOL.liquidityUsd))).toBe(true);
    const total = new Money(1).plus(impactUsdFromReserves("2000", POOL.liquidityUsd)).plus("0.002").toFixed();
    expect(closeTo(realised.totalUsd, total)).toBe(true);
    expect(closeTo(realised.totalBps, new Money(realised.totalUsd).div(1000).times(10000).toFixed())).toBe(true);
  });
});
