import { describe, expect, it } from "vitest";
import type { Study } from "@/lib/headline/study/schema";
import type { Rule } from "@/lib/headline/types";
import { bucketLabel, pathGeometry, studySentence } from "./study-view";

const rule: Rule = {
  token: "T",
  side: "buy",
  minImportance: 20,
  keyword: "",
  sizeUsd: "1000",
  holdingMinutes: 60,
  maxCostBps: "50",
};
const point = (minutes: number, median: string, n = 30) => ({ minutes, n, median, q1: "-5", q3: "9" });
const study = (median15: string, median60: string): Study => ({
  roundTripBps: "40.5",
  all: { priced: 30, byHorizon: [point(15, median15), point(60, median60, 28)] },
  buckets: [],
  path: [point(0, "0"), point(15, median15), point(60, median60)],
});

describe("studySentence", () => {
  it.each([
    [
      "inside the cost",
      "12",
      "30",
      "a median of +0.30% (30 bps) in 60 minutes (n = 28)",
      "The median move is inside the cost.",
    ],
    [
      "larger than the cost",
      "12",
      "-80",
      "a median of -0.80% (-80 bps) in 60 minutes (n = 28)",
      "The median move is larger than the cost",
    ],
  ])(
    "states a move %s, at the horizon nearest the holding time, with the cost beside it",
    (_name, m15, m60, move, tail) => {
      const sentence = studySentence(study(m15, m60), "JUP", rule) ?? "";
      expect(sentence).toContain(`Headlines of importance 20 or more moved JUP ${move}.`);
      expect(sentence).toContain("Your round trip costs 0.41% (40.5 bps) at $1,000.");
      expect(sentence).toContain(tail);
    },
  );

  it("says nothing without a priced headline", () => {
    const empty: Study = {
      ...study("0", "0"),
      all: { priced: 0, byHorizon: [{ minutes: 60, n: 0, median: null, q1: null, q3: null }] },
    };
    expect(studySentence(empty, "JUP", rule)).toBeNull();
  });
});

describe("bucketLabel", () => {
  it("names the importance a bucket holds", () => {
    expect(bucketLabel({ from: 20, to: 44 })).toBe("20 to 44");
    expect(bucketLabel({ from: 60, to: null })).toBe("60 and more");
  });
});

describe("pathGeometry", () => {
  it("puts the cost line above zero and the whole band inside the box", () => {
    const geometry = pathGeometry(study("12", "30"), 300, 100);
    if (geometry === null) throw new Error("expected a geometry");
    expect(geometry.costY).toBeLessThan(geometry.zeroY);
    for (const pair of geometry.band.split(" ")) {
      const [x, y] = pair.split(",").map(Number);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(300);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(100);
    }
  });

  it("draws nothing for fewer than two points", () => {
    expect(pathGeometry({ ...study("1", "2"), path: [point(0, "0")] }, 300, 100)).toBeNull();
  });
});
