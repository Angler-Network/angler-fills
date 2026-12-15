import { describe, expect, it } from "vitest";
import { groupFigures, groupLegs, sortGroups, venuesOf } from "./swap-groups";
import { sampleReport } from "@/tests/support/report-sample";

describe("swap groups", () => {
  const groups = groupLegs(sampleReport().rows);

  it("puts the legs of one transaction in one group", () => {
    const route = groups.find((group) => group.signature === "sig-small-buy");
    expect(route?.legs).toHaveLength(2);
    expect(groups).toHaveLength(6);
  });

  it("names every venue of a route once, in the order of its legs", () => {
    const route = groups.find((group) => group.signature === "sig-small-buy");
    if (route === undefined) throw new Error("the sample has the route");
    const [first, second] = route.legs;
    if (first === undefined || second === undefined) throw new Error("the route has two legs");
    const legs = [first, { ...second, swap: { ...second.swap, dex: "pumpswap" } }, first];
    expect(venuesOf({ legs })).toBe(`${first.swap.dex}, pumpswap`);
    expect(venuesOf({ legs: [first, first] })).toBe(first.swap.dex);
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
