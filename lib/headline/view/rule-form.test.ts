import { describe, expect, it } from "vitest";
import { sampleAddress } from "@/tests/support/solana-samples";
import { readRuleForm, tokenHint } from "./rule-form";

describe("tokenHint", () => {
  it.each([
    ["live mode", false, 0, /Search a token below, or paste its mint/],
    ["the demo with recorded tokens", true, 3, /Pick a recorded token below/],
    [
      "the demo with none recorded: no pointer to buttons that are not there",
      true,
      0,
      /^(?!.*Pick a recorded).*use live mode/,
    ],
  ])("for %s says what is true", (_name, demoMode, recorded, expected) => {
    expect(tokenHint(demoMode, recorded)).toMatch(expected);
  });
});

describe("readRuleForm", () => {
  const valid = {
    token: sampleAddress(1),
    side: "buy",
    minImportance: "30",
    keyword: "",
    sizeUsd: "1000",
    holdingMinutes: "60",
    maxCostBps: "50",
  };

  it("reads a valid form as a rule", () => {
    expect(readRuleForm(valid)).toMatchObject({ rule: { side: "buy", minImportance: 30 }, issues: {} });
  });

  it.each([
    ["minImportance", "abc", "Enter a whole number from 0 to 100"],
    ["minImportance", "-5", "Enter a whole number from 0 to 100"],
    ["minImportance", "101", "Enter a whole number from 0 to 100"],
    ["sizeUsd", "0", "Enter an amount above 0"],
    ["holdingMinutes", "241", "Enter whole minutes from 1 to 240"],
    ["maxCostBps", "-1", "Enter a number at or above 0"],
    ["token", "not a mint", "Pick a token or paste a mint address"],
    ["side", "short", "Pick buy or sell"],
  ])("says what to enter for %s=%j, under that field only", (field, value, message) => {
    const { rule, issues } = readRuleForm({ ...valid, [field]: value });
    expect(rule).toBeNull();
    expect(issues).toEqual({ [field]: message });
  });
});
