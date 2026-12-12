import { describe, expect, it } from "vitest";
import type { Rule } from "@/lib/headline/types";
import { tooFewTradesPlan } from "./too-few";

const rule: Rule = {
  token: "T",
  side: "buy",
  minImportance: 30,
  keyword: "",
  sizeUsd: "1000",
  holdingMinutes: 60,
  maxCostBps: "50",
};
const totals = (parts: Partial<{ taken: number; blockedByCost: number; noPrice: number }>) =>
  ({ taken: 0, blockedByCost: 0, noPrice: 0, ...parts }) as Parameters<typeof tooFewTradesPlan>[0]["totals"];

describe("tooFewTradesPlan", () => {
  it.each([
    [
      "every headline blocked by the cost: raise the limit, not the importance",
      { totals: totals({ blockedByCost: 4 }), costToClear: "62.5", lowest: 0 },
      ["Raise the cost limit to 0.63% (63 bps)"],
    ],
    [
      "every headline without a price: shorten the hold, not the importance",
      { totals: totals({ noPrice: 5 }), costToClear: null, lowest: 0 },
      ["Shorten the hold to 30 minutes"],
    ],
    [
      "few headlines and none lost: lower the importance",
      { totals: totals({ taken: 3 }), costToClear: null, lowest: 0 },
      ["Lower the importance to 20"],
    ],
    [
      "few headlines in the demo: never below the recorded importance",
      { totals: totals({ taken: 3 }), costToClear: null, lowest: 30 },
      [],
    ],
    [
      "a lower importance stops at the lowest the page can run",
      { totals: totals({ taken: 3 }), costToClear: null, lowest: 25 },
      ["Lower the importance to 25"],
    ],
  ])("%s", (_name, given, labels) => {
    const plan = tooFewTradesPlan({
      rule,
      lowestMinImportance: given.lowest,
      totals: given.totals,
      costToClear: given.costToClear,
    });
    expect(plan.actions.map((action) => action.label)).toEqual(labels);
  });

  it("says what took the headlines", () => {
    const plan = tooFewTradesPlan({
      rule,
      lowestMinImportance: 0,
      totals: totals({ blockedByCost: 1, noPrice: 2 }),
      costToClear: "60",
    });
    expect(plan.reasons).toEqual([
      "1 headline blocked by the cost limit of 0.50% (50 bps).",
      "2 headlines with no price near the entry or the exit: the pool trades rarely.",
    ]);
  });
});
