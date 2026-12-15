import { describe, expect, it } from "vitest";
import { sampleReport } from "@/tests/support/report-sample";
import { formatDelay } from "@/lib/shared/format-time";
import { newsOverview, otherSwapsNote, sortLatency } from "./latency-view";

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

describe("newsOverview", () => {
  const ready = () => {
    const { latency } = sampleReport();
    if (latency.status !== "ready") throw new Error("the sample is ready");
    return latency;
  };

  it("counts the swaps that came after a headline, how long after, and what they paid against the price at publication", () => {
    const overview = newsOverview(ready());
    expect(overview.kind).toBe("matches");
    expect(overview.text).toMatch(
      /^3 swaps came 20m to 40m after a headline and paid \u2212?\$[\d,.]+ (more|less) than the price at publication \(counted on 2 of them\)\.$/,
    );
    expect(overview.kind === "matches" && overview.entries.map((entry) => entry.status)).toEqual([
      "matched",
      "matched",
      "no_publication_price",
    ]);
  });

  it("is one line for a wallet with no swap inside the window", () => {
    const latency = ready();
    const none = { ...latency, swaps: latency.swaps.filter((entry) => entry.status === "no_news") };
    expect(newsOverview(none)).toEqual({
      kind: "none",
      text: "No swap of this wallet came within 60 min of a headline.",
    });
  });
});

describe("otherSwapsNote", () => {
  it("names how each swap outside the window was left out, and is silent when none was", () => {
    const { latency } = sampleReport();
    if (latency.status !== "ready") throw new Error("the sample is ready");
    expect(otherSwapsNote(latency)).toBe("The other swaps: 1 no news before the swap, 1 no listed coin, 2 not priced.");
    expect(
      otherSwapsNote({
        ...latency,
        totals: { ...latency.totals, swapsWithoutNews: 0, swapsWithoutListedCoin: 0, swapsNotPriced: 0 },
      }),
    ).toBeNull();
  });
});
