import { describe, expect, it } from "vitest";
import type { BuiltBacktest } from "@/lib/headline/schema/api";
import type { Rule } from "@/lib/headline/types";
import { sampleAddress } from "@/tests/support/solana-samples";
import { featureGrid, type RuleRun, selectFeatured } from "./featured-rule";

const MIN_TRADES = 10;
const BASE = { side: "buy", keyword: "", sizeUsd: "1000", maxCostBps: "150" } as const;
const JUP = sampleAddress(1);
const WIF = sampleAddress(2);

const rule = (token: string, minImportance: number, holdingMinutes: number): Rule => ({
  ...BASE,
  token,
  minImportance,
  holdingMinutes,
});

type Run = {
  token?: string;
  minImportance?: number;
  holdingMinutes?: number;
  taken: number;
  verdict: "edge" | "no_edge" | "not_checked";
  net: string;
  /** The net of each blocked trade, USD. */
  blocked?: string[];
};

function run({
  token = JUP,
  minImportance = 20,
  holdingMinutes = 60,
  taken,
  verdict,
  net,
  blocked = [],
}: Run): RuleRun {
  const trades = [
    ...blocked.map((netUsd) => ({ status: verdict === "no_edge" ? "blocked_no_edge" : "blocked_by_cost", netUsd })),
    { status: "no_price", missing: "entry", entry: null },
  ];
  const response = {
    token: { symbol: token === JUP ? "JUP" : "WIF" },
    result: {
      trades,
      totals: { taken, netPnlUsd: net, hitRate: taken === 0 ? null : "0.6" },
      edge: { verdict },
    },
  } as unknown as BuiltBacktest;
  return { rule: rule(token, minImportance, holdingMinutes), response };
}

const DEFAULT = rule(JUP, 20, 60);

describe("selectFeatured", () => {
  it.each([
    {
      name: "picks the edge rule with the best net after cost",
      runs: [
        run({ taken: 12, verdict: "edge", net: "40" }),
        run({ token: WIF, holdingMinutes: 15, taken: 11, verdict: "edge", net: "95.5" }),
        run({ token: WIF, holdingMinutes: 240, taken: 30, verdict: "no_edge", net: "500", blocked: ["-3"] }),
      ],
      expected: { kind: "edge", symbol: "WIF", taken: 11, netPnlUsd: "95.5", rule: rule(WIF, 20, 15) },
    },
    {
      name: "breaks a tie on net by the larger sample",
      runs: [
        run({ holdingMinutes: 15, taken: 10, verdict: "edge", net: "50" }),
        run({ holdingMinutes: 240, taken: 14, verdict: "edge", net: "50" }),
      ],
      expected: { kind: "edge", taken: 14, rule: rule(JUP, 20, 240) },
    },
    {
      name: "ignores an edge rule under the minimum of taken trades, and one that lost after cost",
      runs: [
        run({ holdingMinutes: 15, taken: MIN_TRADES - 1, verdict: "edge", net: "900" }),
        run({ holdingMinutes: 240, taken: 25, verdict: "edge", net: "-12", blocked: ["-1"] }),
        run({ taken: 20, verdict: "no_edge", net: "0", blocked: ["-2.5", "1.25", "-4.75"] }),
      ],
      expected: { kind: "guard", symbol: "JUP", blocked: 3, gained: 1, avoidedLossUsd: "6", rule: DEFAULT },
    },
    {
      name: "frames the default rule by the net of every trade its guard blocked, gains with losses, not another rule",
      runs: [
        run({ token: WIF, taken: 0, verdict: "no_edge", net: "0", blocked: ["-100"] }),
        run({ taken: 0, verdict: "no_edge", net: "0", blocked: ["-0.40", "-0.35", "0.10"] }),
      ],
      expected: { kind: "guard", symbol: "JUP", blocked: 3, gained: 1, avoidedLossUsd: "0.65", rule: DEFAULT },
    },
    {
      name: "takes the first run when the default rule was not run",
      runs: [run({ token: WIF, taken: 0, verdict: "no_edge", net: "0", blocked: ["-3"] })],
      expected: { kind: "guard", symbol: "WIF", blocked: 1, gained: 0, avoidedLossUsd: "3" },
    },
    {
      name: "shows the rule alone when the blocked trades would have gained in total, though some lost",
      runs: [run({ taken: 0, verdict: "no_edge", net: "0", blocked: ["-1", "5"] })],
      expected: { kind: "plain", symbol: "JUP", rule: DEFAULT },
    },
    {
      name: "shows the rule alone when the guard blocked nothing at a loss",
      runs: [run({ taken: 3, verdict: "not_checked", net: "1", blocked: ["2"] })],
      expected: { kind: "plain", symbol: "JUP", rule: DEFAULT },
    },
  ])("$name", ({ runs, expected }) => {
    expect(selectFeatured(runs, MIN_TRADES, DEFAULT)).toMatchObject(expected);
  });

  it("features nothing without a run", () => {
    expect(selectFeatured([], MIN_TRADES, DEFAULT)).toBeNull();
  });
});

describe("featureGrid", () => {
  it("runs every setting of one token before the next, and stops at the budget", () => {
    const grid = featureGrid([JUP, WIF], { minImportance: [20, 40], holdingMinutes: [15, 60, 240], max: 8 }, BASE);
    expect(grid.map(({ token, minImportance, holdingMinutes }) => [token, minImportance, holdingMinutes])).toEqual([
      [JUP, 20, 15],
      [JUP, 20, 60],
      [JUP, 20, 240],
      [JUP, 40, 15],
      [JUP, 40, 60],
      [JUP, 40, 240],
      [WIF, 20, 15],
      [WIF, 20, 60],
    ]);
    expect(grid[0]).toMatchObject(BASE);
  });
});
