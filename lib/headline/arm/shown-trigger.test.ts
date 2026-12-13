import { describe, expect, it } from "vitest";
import type { Rule } from "@/lib/headline/types";
import { shownTrigger } from "./shown-trigger";

const RULE: Rule = {
  token: "JUP",
  side: "buy",
  minImportance: 20,
  keyword: "",
  sizeUsd: "1000",
  holdingMinutes: 60,
  maxCostBps: "100",
};
const decided = { status: "decided", costBps: "17.3" } as const;

describe("shownTrigger", () => {
  it("shows the decision while the rule it was checked for is the page's rule", () => {
    expect(shownTrigger(decided, RULE, RULE, false)).toBe(decided);
  });

  it.each([
    ["Try a size that blocks runs the rule again at a new size", { ...RULE, sizeUsd: "13923" }],
    ["the same rule run again is a new run", { ...RULE }],
  ])("hides the old decision when %s", (_name, next) => {
    expect(shownTrigger(decided, RULE, next, false)).toEqual({ status: "idle" });
  });

  it("keeps a decision whose swap the wallet is signing", () => {
    expect(shownTrigger(decided, RULE, { ...RULE, sizeUsd: "13923" }, true)).toBe(decided);
  });
});
