import { describe, expect, it } from "vitest";
import { estimateTradeCost, isAboveLimit } from "@/lib/headline/cost";
import { COST_TOTAL_BPS, COST_TOTAL_USD, POOL, RULE, closeTo } from "@/lib/headline/test-helpers";
import { type GuardInput, runGuard } from "./guard";

// RULE: size 1000, limit 25 bps. POOL: 1998000 of liquidity, so each leg costs 1 USD and the round trip 20.02 bps.
const BASE: GuardInput = {
  rule: RULE,
  pool: { address: POOL.address, liquidityUsd: POOL.liquidityUsd },
  networkFeeLamports: 5000,
  solPriceUsd: "200",
  thinShare: "0.01",
  quotePriceImpact: "0.0010",
};

const kinds = (input: Partial<GuardInput>) => runGuard({ ...BASE, ...input }).reasons.map((reason) => reason.kind);

describe("runGuard", () => {
  it("allows a trade under the limit, with the engine's own numbers", () => {
    const result = runGuard(BASE);
    expect(result.allowed).toBe(true);
    expect(result.reasons).toEqual([]);
    expect(closeTo(result.estimate?.totalUsd ?? "", COST_TOTAL_USD)).toBe(true);
    expect(closeTo(result.estimate?.estimatedCostBps ?? "", COST_TOTAL_BPS)).toBe(true);
    expect(result.quoteImpactBps).toBe("10");
  });

  it("blocks when the estimate is above the limit, and an estimate equal to it passes, as in the backtest", () => {
    expect(kinds({ rule: { ...RULE, maxCostBps: "15" } })).toEqual(["cost_above_limit"]);
    expect(kinds({ rule: { ...RULE, maxCostBps: COST_TOTAL_BPS } })).toEqual([]);
  });

  it("blocks exactly when the backtest's engine gate does", () => {
    for (const maxCostBps of ["20.01", "20.02", "20.03"]) {
      const rule = { ...RULE, maxCostBps };
      const gate = isAboveLimit(estimateTradeCost(rule, POOL, { networkFeeLamports: 5000, solPriceUsd: "200" }));
      expect(kinds({ rule }).includes("cost_above_limit")).toBe(gate);
    }
  });

  it("blocks a trade that is 1% of the pool or more, even when its cost is under the limit", () => {
    const thin = runGuard({
      ...BASE,
      pool: { address: POOL.address, liquidityUsd: "100000" },
      rule: { ...RULE, maxCostBps: "10000" },
    });
    expect(thin.reasons).toEqual([{ kind: "thin_liquidity", tradeShare: "0.01", threshold: "0.01" }]);
  });

  it("blocks on the quote's own price impact whatever its sign, and a missing liquidity figure", () => {
    expect(kinds({ quotePriceImpact: "-0.0030" })).toEqual(["quote_impact_above_limit"]);
    expect(kinds({ pool: { address: POOL.address, liquidityUsd: null } })).toContain("liquidity_unknown");
    expect(kinds({ pool: null })).toContain("liquidity_unknown");
  });
});
