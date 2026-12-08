import { describe, expect, it } from "vitest";
import { ruleSchema } from "./rule";
import { RULE } from "./test-helpers";

describe("ruleSchema", () => {
  it("accepts the rule and rejects out-of-range fields", () => {
    expect(ruleSchema.safeParse(RULE).success).toBe(true);
    expect(ruleSchema.safeParse({ ...RULE, minImportance: 101 }).success).toBe(false);
    expect(ruleSchema.safeParse({ ...RULE, sizeUsd: "0" }).success).toBe(false);
    expect(ruleSchema.safeParse({ ...RULE, sizeUsd: "abc" }).success).toBe(false);
    expect(ruleSchema.safeParse({ ...RULE, holdingMinutes: 0 }).success).toBe(false);
    expect(ruleSchema.safeParse({ ...RULE, maxCostBps: "-1" }).success).toBe(false);
  });
});
