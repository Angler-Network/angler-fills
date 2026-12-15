import { describe, expect, it } from "vitest";
import { flagThinLiquidity } from "@/lib/shared/market/thin-liquidity";
import { Money } from "@/lib/shared/money";
import { blockingSizeOn, blockingSizeText, blockingSizeUsd } from "./blocking-size";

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

describe("blockingSizeText", () => {
  it("names the pool and the liquidity the size is a share of", () => {
    const size = blockingSizeOn({ name: "JUP / SOL", dex: "Meteora", reserveInUsd: "1391161" }, "0.01");
    expect(blockingSizeText(size)).toBe(
      "Sets the size to $13,912, 1% of JUP / SOL on Meteora ($1,391,161 today), the share the guard calls thin, and runs the backtest again. Then replay a headline to see the guard block it.",
    );
  });

  it("says what is missing when the pool has no liquidity", () => {
    expect(blockingSizeOn({ name: "JUP / SOL", dex: null, reserveInUsd: null }, "0.01")).toBeNull();
    expect(blockingSizeText(null)).toBe("Needs the pool's liquidity, which is not known for this token.");
  });
});
