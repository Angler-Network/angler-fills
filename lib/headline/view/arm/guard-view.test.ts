import { describe, expect, it } from "vitest";
import { type GuardResult, runGuard } from "@/lib/headline/arm/trigger/guard";
import type { Rule } from "@/lib/headline/types";
import { guardRows, reasonText, verdictSentence } from "./guard-view";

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
  measured: null,
  payPriceUsd: "1",
  edge: null,
  allowMissingPrices: false,
};

describe("verdictSentence", () => {
  it("names the cost and the limit when the guard allows", () => {
    const guard = runGuard({ ...base, pool: { address: "P", liquidityUsd: "1500000" } });
    expect(guard.allowed).toBe(true);
    expect(verdictSentence(guard, null)).toMatch(
      /^Allowed: estimated cost [\d.]+% \([\d.]+ bps\) is under your 0\.50% \(50 bps\) limit\.$/,
    );
  });

  it("names the cost and the median move when the edge check blocks, as in the backtest", () => {
    // 1000 USD in a 1.5M pool: the round trip costs about 13 bps, the median move of the headlines 1.9 bps.
    const edge = { n: 36, minSample: 10, medianMoveBps: "1.9", holdingMinutes: 60 };
    const guard = runGuard({ ...base, edge, pool: { address: "P", liquidityUsd: "1500000" } });
    expect(verdictSentence(guard, null)).toMatch(
      /^Blocked: no edge\. Cost [\d.]+ bps is above the median move of 1\.9 bps after 60 min \(n = 36\)\.$/,
    );
  });

  it("allows, and says the edge was not checked, with fewer headlines than the minimum", () => {
    const edge = { n: 4, minSample: 10, medianMoveBps: "1.9", holdingMinutes: 60 };
    const guard = runGuard({ ...base, edge, pool: { address: "P", liquidityUsd: "1500000" } });
    expect(verdictSentence(guard, null)).toMatch(
      / Edge not checked: fewer than 10 headlines with a price \(n = 4\)\.$/,
    );
  });

  it("names the cost, the limit, the pool and the share of the pool when the cost blocks", () => {
    const guard = runGuard({ ...base, quotePriceImpact: null, pool: { address: "P", liquidityUsd: "26113" } });
    expect(verdictSentence(guard, "JUP / SOL on Meteora")).toBe(
      "Blocked: estimated cost 14.23% (1422.8 bps) is above your 0.50% (50 bps) limit. Pool JUP / SOL on Meteora, $26,113; your trade is 3.82% of it.",
    );
  });

  it("puts the cost first when only the cost blocks, and leaves the share to the thin-liquidity sentence", () => {
    const guard = runGuard({
      ...base,
      rule: { ...RULE, maxCostBps: "5" },
      quotePriceImpact: null,
      pool: { address: "P", liquidityUsd: "1500000" },
    });
    expect(verdictSentence(guard, null)).toMatch(
      /^Blocked: estimated cost [\d.]+% \([\d.]+ bps\) is above your 0\.05% \(5 bps\) limit\. Pool \$1,500,000; your trade is 0\.0666% of it\.$/,
    );
  });

  it("says why when no liquidity is known", () => {
    const guard = runGuard({ ...base, pool: { address: "P", liquidityUsd: null } });
    expect(verdictSentence(guard, null)).toBe("Blocked: Coingecko gives no liquidity for this token's pool.");
  });
});

describe("the pool of the liquidity and of the thin share", () => {
  // $13,923 in a $1,391,161 pool: 1% of it, the thin share. The liquidity shown and the share are of the same pool.
  const guard = runGuard({
    ...base,
    rule: { ...RULE, sizeUsd: "13923", maxCostBps: "100" },
    thinShare: "0.01",
    pool: { address: "P", liquidityUsd: "1391161" },
  });
  const pool = "JUP / SOL on Meteora";

  it("names the pool in the liquidity row and the share row", () => {
    const labels = guardRows(guard, pool).map((row) => row.label);
    expect(labels).toContain("Liquidity of JUP / SOL on Meteora (CoinGecko token pools, today's value)");
    expect(labels).toContain("Share of JUP / SOL on Meteora against the thin share");
    expect(guardRows(guard, pool).find((row) => row.label.startsWith("Liquidity of"))?.value).toBe("$1,391,161");
  });

  it("names the same pool in the thin-liquidity reason", () => {
    const thin = guard.reasons.find((reason) => reason.kind === "thin_liquidity");
    expect(thin).toBeDefined();
    if (thin === undefined) return;
    expect(reasonText(thin, pool)).toBe(
      "The trade is 1% of the liquidity of JUP / SOL on Meteora, at or above the thin-liquidity share of 1%.",
    );
  });
});

describe("the impact rows name the real source of the cost", () => {
  const pool = { address: "P", liquidityUsd: "1391161" };
  const labelsOf = (input: Partial<Parameters<typeof runGuard>[0]>) =>
    guardRows(runGuard({ ...base, pool, ...input }), null)
      .map((row) => row.label)
      .filter((label) => /^(Entry|Exit) impact /.test(label));

  it.each([
    [
      "quotes at size and at the reference",
      { measured: { entry: "0.0011", exit: "0.0007" } },
      [
        "Entry impact (measured from Jupiter quotes at size and at the reference size)",
        "Exit impact (measured from Jupiter quotes at size and at the reference size)",
      ],
    ],
    [
      "the quote's own price impact",
      {},
      [
        "Entry impact (the Jupiter quote's own price impact)",
        "Exit impact (the entry quote's price impact, counted again)",
      ],
    ],
    [
      "no quote: the pool model, as a fallback",
      { quotePriceImpact: null },
      [
        "Entry impact (fallback, no quote: constant product on the pool's liquidity)",
        "Exit impact (fallback, no quote: constant product on the pool's liquidity)",
      ],
    ],
  ])("%s", (_name, input, labels) => {
    expect(labelsOf(input)).toEqual(labels);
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
    expect(verdictSentence(guard, null)).toBe(sentence);
  });
});
