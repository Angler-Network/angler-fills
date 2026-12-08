import { describe, expect, it } from "vitest";
import { sampleReport } from "./test-sample";
import { formatDelay, sortLatency } from "./latency-view";

describe("formatDelay", () => {
  it("shows the two largest units of the whole seconds", () => {
    expect(formatDelay("42")).toBe("42 s");
    expect(formatDelay("312")).toBe("5 min 12 s");
    expect(formatDelay("7500")).toBe("2 h 5 min");
    expect(formatDelay("183600")).toBe("2 d 3 h");
  });

  it("rounds the milliseconds of an ingest time to a whole second", () => {
    expect(formatDelay("59.5")).toBe("1 min 0 s");
    expect(formatDelay("59.4")).toBe("59 s");
  });
});

describe("sortLatency", () => {
  const entries = () => {
    const { latency } = sampleReport();
    if (latency.status !== "ready") throw new Error("the sample is ready");
    return latency.swaps;
  };

  it("puts the dearest delay cost first, then every other outcome in a fixed order, and drops none", () => {
    const sorted = sortLatency(entries());
    expect(sorted).toHaveLength(entries().length);
    expect(sorted.map((entry) => entry.status)).toEqual([
      "matched",
      "matched",
      "no_publication_price",
      "no_news",
      "no_listed_coin",
      "swap_not_priced",
      "swap_not_priced",
    ]);
    const [first, second] = sorted;
    expect(
      first?.status === "matched" &&
        second?.status === "matched" &&
        Number(first.delayCostUsd) >= Number(second.delayCostUsd),
    ).toBe(true);
  });

  it("does not depend on the input order", () => {
    expect(sortLatency([...entries()].reverse())).toEqual(sortLatency(entries()));
  });
});
