import { describe, expect, it } from "vitest";
import { groupFigures, groupLegs, sortGroups } from "./swap-groups";
import { sampleReport } from "./test-sample";

describe("swap groups", () => {
  const groups = groupLegs(sampleReport().rows);

  it("puts the legs of one transaction in one group", () => {
    const route = groups.find((group) => group.signature === "sig-small-buy");
    expect(route?.legs).toHaveLength(2);
    expect(groups).toHaveLength(6);
  });

  it("sums the cost of the priced legs and takes the rate over their sold worth", () => {
    const route = groups.find((group) => group.signature === "sig-small-buy");
    const [first, second] = route?.priced ?? [];
    const figures = route === undefined ? null : groupFigures(route);
    expect(figures).toEqual({ valueIn: "120", totalCost: "0.30075", costBps: "25.0625" });
    expect(Number(first?.totalCost) + Number(second?.totalCost)).toBeCloseTo(0.30075, 12);
    const unpriced = groups.find((group) => group.signature === "sig-no-price");
    expect(unpriced === undefined ? undefined : groupFigures(unpriced)).toBeNull();
  });

  it("lists transactions with a priced leg first, by cost or by time, then the rest", () => {
    expect(sortGroups(groups, "cost").map((group) => group.signature)).toEqual([
      "sig-thin-sell",
      "sig-small-buy",
      "sig-no-fee",
      "sig-gain",
      "sig-no-price",
      "sig-invalid",
    ]);
    expect(sortGroups(groups, "time").map((group) => group.signature)).toEqual([
      "sig-small-buy",
      "sig-no-fee",
      "sig-thin-sell",
      "sig-gain",
      "sig-no-price",
      "sig-invalid",
    ]);
  });
});
