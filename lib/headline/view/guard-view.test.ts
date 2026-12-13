import { describe, expect, it } from "vitest";
import { type GuardResult, runGuard } from "@/lib/headline/arm/guard";
import type { Rule } from "@/lib/headline/types";
import { verdictSentence } from "./guard-view";

const RULE: Rule = {
  token: "JUP",
  side: "buy",
  minImportance: 30,
  keyword: "",
  sizeUsd: "1000",
  holdingMinutes: 60,
  maxCostBps: "50",
};
const base = {
  rule: RULE,
  networkFeeLamports: 5000,
  solPriceUsd: "60",
  thinShare: "0.05",
  quotePriceImpact: "0.0001",
  quotedImpactFloor: null,
  payPriceUsd: "1",
  edge: null,
  allowMissingPrices: false,
};

describe("verdictSentence", () => {
  it("names the cost and the limit when the guard allows", () => {
    const guard = runGuard({ ...base, pool: { address: "P", liquidityUsd: "1500000" } });
    expect(guard.allowed).toBe(true);
    expect(verdictSentence(guard)).toMatch(
      /^Allowed: estimated cost [\d.]+% \([\d.]+ bps\) is under your 0\.50% \(50 bps\) limit\.$/,
    );
  });

  it("names the cost and the median move when the edge check blocks, as in the backtest", () => {
    // 1000 USD in a 1.5M pool: the round trip costs about 13 bps, the median move of the headlines 1.9 bps.
    const edge = { n: 36, minSample: 10, medianMoveBps: "1.9", holdingMinutes: 60 };
    const guard = runGuard({ ...base, edge, pool: { address: "P", liquidityUsd: "1500000" } });
    expect(verdictSentence(guard)).toMatch(
      /^Blocked: no edge\. Cost [\d.]+ bps is above the median move of 1\.9 bps after 60 min \(n = 36\)\.$/,
    );
  });

  it("allows, and says the edge was not checked, with fewer headlines than the minimum", () => {
    const edge = { n: 4, minSample: 10, medianMoveBps: "1.9", holdingMinutes: 60 };
    const guard = runGuard({ ...base, edge, pool: { address: "P", liquidityUsd: "1500000" } });
    expect(verdictSentence(guard)).toMatch(/ Edge not checked: fewer than 10 headlines with a price \(n = 4\)\.$/);
  });

  it("names the cost, the limit, the pool and the share of the pool when the cost blocks", () => {
    const guard = runGuard({ ...base, quotePriceImpact: null, pool: { address: "P", liquidityUsd: "26113" } });
    expect(verdictSentence(guard)).toBe(
      "Blocked: estimated cost 14.23% (1422.8 bps) is above your 0.50% (50 bps) limit. Pool $26,113; your trade is 3.82% of it.",
    );
  });

  it("puts the cost first when only the cost blocks, and leaves the share to the thin-liquidity sentence", () => {
    const guard = runGuard({
      ...base,
      rule: { ...RULE, maxCostBps: "5" },
      quotePriceImpact: null,
      pool: { address: "P", liquidityUsd: "1500000" },
    });
    expect(verdictSentence(guard)).toMatch(
      /^Blocked: estimated cost [\d.]+% \([\d.]+ bps\) is above your 0\.05% \(5 bps\) limit\. Pool \$1,500,000; your trade is 0\.0666% of it\.$/,
    );
  });

  it("says why when no liquidity is known", () => {
    const guard = runGuard({ ...base, pool: { address: "P", liquidityUsd: null } });
    expect(verdictSentence(guard)).toBe("Blocked: Coingecko gives no liquidity for this token's pool.");
  });
});

describe("the boundary of the limit", () => {
  const guardAt = (cost: string, allowed: boolean) =>
    ({
      allowed,
      reasons: allowed ? [] : [{ kind: "cost_above_limit", estimatedCostBps: cost, limitBps: "50" }],
      estimate: { estimatedCostBps: cost, limitBps: "50", poolLiquidityUsd: "1500000" },
      thin: { flagged: false, tradeShare: null, threshold: "0.05" },
      quoteImpactBps: null,
    }) as unknown as GuardResult;

  it.each([
    [
      "a cost a hair above the limit does not print the same number twice",
      guardAt("50.04", false),
      "Blocked: estimated cost 0.50% (50.04 bps) is above your 0.50% (50.00 bps) limit.",
    ],
    [
      "a cost equal to the limit says so",
      guardAt("50", true),
      "Allowed: estimated cost 0.50% (50.00 bps) equals your limit.",
    ],
    [
      "a cost well under the limit keeps the usual rounding",
      guardAt("28.9", true),
      "Allowed: estimated cost 0.29% (28.9 bps) is under your 0.50% (50 bps) limit.",
    ],
  ])("%s", (_name, guard, sentence) => {
    expect(verdictSentence(guard)).toBe(sentence);
  });
});
