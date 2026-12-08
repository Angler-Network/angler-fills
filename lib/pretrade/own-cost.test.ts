import { describe, expect, it } from "vitest";
import { ownTokenCost } from "./own-cost";

const totals = { valueIn: "100", priceCost: "0.5", networkFee: "0.01", totalCost: "0.51", costBps: "51" };

describe("ownTokenCost", () => {
  it("takes the cost and swap count of the token's own totals", () => {
    const byToken = [
      { key: "other", swaps: 9, ...totals, costBps: "7" },
      { key: "mint", swaps: 3, ...totals },
    ];
    expect(ownTokenCost(byToken, "mint")).toEqual({ costBps: "51", swaps: 3 });
  });

  it("is null for a token the wallet never swapped", () => {
    expect(ownTokenCost([{ key: "other", swaps: 1, ...totals }], "mint")).toBeNull();
    expect(ownTokenCost([], "mint")).toBeNull();
  });
});
