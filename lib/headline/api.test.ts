import { describe, expect, it } from "vitest";
import { sampleAddress } from "@/lib/test/solana-samples";
import { backtestQuerySchema } from "./api";

const query = {
  token: sampleAddress(1),
  minImportance: "70",
  sizeUsd: "1000",
  holdingMinutes: "60",
  maxCostBps: "50",
};

describe("backtestQuerySchema", () => {
  it("reads a rule from the query text", () => {
    expect(backtestQuerySchema.parse(query)).toEqual({
      token: query.token,
      minImportance: 70,
      sizeUsd: "1000",
      holdingMinutes: 60,
      maxCostBps: "50",
    });
  });

  it.each([
    ["minImportance", ""],
    ["minImportance", "0x10"],
    ["minImportance", "1e1"],
    ["minImportance", " 70"],
    ["holdingMinutes", ""],
    ["holdingMinutes", "0x10"],
    ["holdingMinutes", "-5"],
    ["sizeUsd", "0x10"],
    ["maxCostBps", ""],
  ])("refuses %s=%j instead of reading it as a number", (field, value) => {
    expect(backtestQuerySchema.safeParse({ ...query, [field]: value }).success).toBe(false);
  });

  it("still checks the rule's limits after the text is read", () => {
    expect(backtestQuerySchema.safeParse({ ...query, minImportance: "101" }).success).toBe(false);
    expect(backtestQuerySchema.safeParse({ ...query, holdingMinutes: "0" }).success).toBe(false);
  });
});
