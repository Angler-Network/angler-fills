import { describe, expect, it } from "vitest";
import { sampleAddress } from "@/tests/support/solana-samples";
import { backtestQuerySchema } from "./api";
import { KEYWORD_MAX_LENGTH } from "../types";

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
      side: "buy",
      minImportance: 70,
      keyword: "",
      sizeUsd: "1000",
      holdingMinutes: 60,
      maxCostBps: "50",
    });
  });

  it("reads a sell rule with a keyword, trimmed", () => {
    expect(backtestQuerySchema.parse({ ...query, side: "sell", keyword: " listing " })).toMatchObject({
      side: "sell",
      keyword: "listing",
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
    ["side", "short"],
    ["keyword", "x".repeat(KEYWORD_MAX_LENGTH + 1)],
  ])("refuses %s=%j instead of reading it as a number", (field, value) => {
    expect(backtestQuerySchema.safeParse({ ...query, [field]: value }).success).toBe(false);
  });
});
