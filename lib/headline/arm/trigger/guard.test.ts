import { describe, expect, it } from "vitest";
import { COST_TOTAL_BPS, COST_TOTAL_USD, POOL, RULE, closeTo } from "@/tests/support/headline-helpers";
import { type GuardInput, runGuard } from "./guard";

// RULE: size 1000, limit 25 bps. POOL: 1998000 of liquidity, so each leg costs 1 USD and the round trip 20.02 bps.
const BASE: GuardInput = {
  rule: RULE,
  pool: { address: POOL.address, liquidityUsd: POOL.liquidityUsd },
  networkFeeLamports: 5000,
  solPriceUsd: "200",
  thinShare: "0.01",
  quotePriceImpact: "0.0010",
  measured: null,
  payPriceUsd: "1",
  edge: null,
  allowMissingPrices: false,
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

  it("prices both swaps at the quote's impact when there is a quote, and on the pool without one", () => {
    // 1000 in a 26113 pool costs 7.1% a swap by the pool model; the quote says 5 bps.
    const small = { address: POOL.address, liquidityUsd: "26113" };
    const quoted = runGuard({ ...BASE, pool: small, quotePriceImpact: "0.0005", thinShare: "1" });
    expect(quoted.estimate?.impactSource).toBe("quote");
    expect(closeTo(quoted.estimate?.estimatedCostBps ?? "", "10.02")).toBe(true);
    expect(quoted.allowed).toBe(true);
    const modelled = runGuard({ ...BASE, pool: small, quotePriceImpact: null, thinShare: "1" });
    expect(modelled.estimate?.impactSource).toBe("pool_model");
    expect(kinds({ pool: small, quotePriceImpact: null, thinShare: "1" })).toEqual(["cost_above_limit"]);
  });

  it("prices each swap at the cost measured by its own quotes, not the quote's impact figure", () => {
    // A stock route whose impact figure says 0.04% while its quotes at size cost 0.354% in and 0.64% out.
    const measured = runGuard({ ...BASE, quotePriceImpact: "0.0004", measured: { entry: "0.00354", exit: "0.0064" } });
    expect(measured.estimate?.entry.impactFraction).toBe("0.00354");
    expect(measured.estimate?.exit.impactFraction).toBe("0.0064");
    expect(measured.reasons.map((reason) => reason.kind)).toEqual(["cost_above_limit"]);
    // Without the measured quotes, the quote's own figure prices both swaps.
    const own = runGuard({ ...BASE, quotePriceImpact: "0.0050", measured: null });
    expect(own.estimate?.entry.impactFraction).toBe("0.005");
    expect(own.estimate?.exit.impactFraction).toBe("0.005");
  });

  it("blocks when the estimate is above the limit, and an estimate equal to it passes, as in the backtest", () => {
    expect(kinds({ rule: { ...RULE, maxCostBps: "15" } })).toEqual(["cost_above_limit"]);
    expect(kinds({ rule: { ...RULE, maxCostBps: COST_TOTAL_BPS } })).toEqual([]);
  });

  // The round trip costs 20.02 bps here: a median move of 20 is below it, of 20.1 or more is not.
  it.each([
    ["the cost is above the median move", "20", 12, ["no_edge"]],
    ["the median move is just above the cost", "20.1", 12, []],
    ["the median move is above the cost", "140", 12, []],
    ["the median move is negative", "-30", 12, ["no_edge"]],
    ["fewer headlines than the minimum, however small the move", "1", 9, []],
  ])("edge check: %s", (_name, medianMoveBps, n, expected) => {
    const edge = { n, minSample: 10, medianMoveBps, holdingMinutes: 10 };
    const result = runGuard({ ...BASE, edge });
    expect(result.reasons.map((reason) => reason.kind)).toEqual(expected);
    expect(result.edge?.verdict).toBe(n < 10 ? "not_checked" : expected.length === 0 ? "edge" : "no_edge");
  });

  it("says which numbers decided the edge block", () => {
    const edge = { n: 36, minSample: 10, medianMoveBps: "1.9", holdingMinutes: 60 };
    expect(runGuard({ ...BASE, edge }).reasons).toEqual([
      { kind: "no_edge", costBps: expect.stringMatching(/^20\.0/), medianMoveBps: "1.9", n: 36, holdingMinutes: 60 },
    ]);
  });

  it("blocks a trade that is 1% of the pool or more, even when its cost is under the limit", () => {
    const thin = runGuard({
      ...BASE,
      pool: { address: POOL.address, liquidityUsd: "100000" },
      rule: { ...RULE, maxCostBps: "10000" },
    });
    expect(thin.reasons).toEqual([{ kind: "thin_liquidity", tradeShare: "0.01", threshold: "0.01" }]);
  });

  it.each([
    ["no SOL price", { solPriceUsd: null }, ["SOL"]],
    ["no USDC price", { payPriceUsd: null }, ["USDC"]],
    ["neither price", { solPriceUsd: null, payPriceUsd: null }, ["USDC", "SOL"]],
  ])("blocks live on %s, because the size and the fee would be guesses", (_name, prices, missing) => {
    expect(runGuard({ ...BASE, ...prices, quotePriceImpact: null }).reasons).toEqual([
      { kind: "price_unavailable", missing },
    ]);
  });

  it("lets demo mode go on without prices, and a rule under its limit passes", () => {
    const demo = runGuard({ ...BASE, solPriceUsd: null, payPriceUsd: null, allowMissingPrices: true });
    expect(demo.allowed).toBe(true);
  });

  it("blocks on the quote's own price impact whatever its sign, and a missing liquidity figure", () => {
    expect(kinds({ quotePriceImpact: "-0.0030" })).toEqual(["cost_above_limit", "quote_impact_above_limit"]);
    expect(kinds({ pool: { address: POOL.address, liquidityUsd: null } })).toContain("liquidity_unknown");
    expect(kinds({ pool: null })).toContain("liquidity_unknown");
  });
});
