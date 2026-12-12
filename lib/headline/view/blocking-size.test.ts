import { describe, expect, it } from "vitest";
import { flagThinLiquidity } from "@/lib/report/thin-liquidity";
import { Money } from "@/lib/money";
import { blockingSizeUsd } from "./blocking-size";

describe("blockingSizeUsd", () => {
  it.each([
    ["a pool of $26,113 at a 5% share", "26113", "0.05", "1306"],
    ["a share that gives a whole number of dollars", "1500000", "0.05", "75000"],
    ["a pool with no known liquidity", null, "0.05", null],
    ["a pool with no liquidity", "0", "0.05", null],
    ["a share that is not a number", "26113", "x", null],
  ])("for %s", (_name, reserve, share, expected) => {
    expect(blockingSizeUsd(reserve, share)).toBe(expected);
  });

  it("is a size the thin-liquidity check flags, whatever the pool", () => {
    for (const reserve of ["26113", "1500000", "999.99", "0.5"]) {
      const size = blockingSizeUsd(reserve, "0.05");
      expect(flagThinLiquidity(new Money(size ?? "0"), reserve, "0.05").flagged).toBe(true);
    }
  });
});
