import { describe, expect, it } from "vitest";
import { ruleSchema } from "./rule";
import { RULE } from "./test-helpers";

describe("ruleSchema", () => {
  it("accepts the rule", () => {
    expect(ruleSchema.safeParse(RULE).success).toBe(true);
  });

  it.each([
    ["an importance above 100", { minImportance: 101 }],
    ["an importance below 0", { minImportance: -1 }],
    ["a size of 0", { sizeUsd: "0" }],
    ["a negative size", { sizeUsd: "-5" }],
    ["a size that is not a decimal", { sizeUsd: "abc" }],
    ["a holding time of 0", { holdingMinutes: 0 }],
    ["a negative holding time", { holdingMinutes: -3 }],
    ["a holding time under a whole minute", { holdingMinutes: 0.5 }],
    ["a negative cost limit", { maxCostBps: "-1" }],
  ])("rejects %s", (_name, override) => {
    expect(ruleSchema.safeParse({ ...RULE, ...override }).success).toBe(false);
  });
});
