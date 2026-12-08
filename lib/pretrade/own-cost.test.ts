import { describe, expect, it } from "vitest";
import { ownCostFromReport, ownTokenCost } from "./own-cost";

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

describe("ownCostFromReport", () => {
  const report = (byToken: Parameters<typeof ownTokenCost>[0]) => ({
    dataAsOf: "2026-12-08T13:06:35.188Z",
    mode: "demo" as const,
    window: { from: "2026-11-09T13:06", to: "2026-12-08T13:06" },
    totals: { byToken },
  });
  const read = { readAt: "2026-12-08T13:06:35.188Z", mode: "demo" };

  it("has the average, and when the report was read", () => {
    expect(ownCostFromReport(report([{ key: "mint", swaps: 3, ...totals }]), "mint")).toEqual({
      status: "ready",
      own: { costBps: "51", swaps: 3 },
      read,
    });
  });

  it("says there is no swap of the token, and for which span, so the reader knows the report ran", () => {
    expect(ownCostFromReport(report([{ key: "other", swaps: 1, ...totals }]), "mint")).toEqual({
      status: "none",
      window: { from: "2026-11-09T13:06", to: "2026-12-08T13:06" },
      read,
    });
  });
});
