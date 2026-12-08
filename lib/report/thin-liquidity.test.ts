import { describe, expect, it } from "vitest";
import { Money } from "../money";
import { flagThinLiquidity } from "./thin-liquidity";

describe("flagThinLiquidity", () => {
  it("flags a trade exactly at the threshold, and not one cent below", () => {
    expect(flagThinLiquidity(new Money("100"), "10000", "0.01")).toMatchObject({ flagged: true, tradeShare: "0.01" });
    expect(flagThinLiquidity(new Money("99.99"), "10000", "0.01").flagged).toBe(false);
  });

  it("neither flags nor clears a trade when the liquidity is unknown or zero", () => {
    for (const liquidity of [null, "0"]) {
      expect(flagThinLiquidity(new Money("100"), liquidity, "0.01")).toMatchObject({ flagged: null, tradeShare: null });
    }
  });
});
