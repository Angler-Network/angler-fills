import { describe, expect, it } from "vitest";
import { bucketCounts, countAtOrAbove, HISTOGRAM_BUCKETS, importanceCounts } from "./profile";

describe("bucketCounts", () => {
  it("counts each score in its bar, and puts 100 in the last bar", () => {
    const counts = bucketCounts([0, 9, 10, 38, 38, 99, 100]);
    expect(counts).toHaveLength(HISTOGRAM_BUCKETS);
    expect(counts).toEqual([2, 1, 0, 2, 0, 0, 0, 0, 0, 2]);
  });

  it("is all zeros with no score", () => {
    expect(bucketCounts([])).toEqual(Array.from({ length: HISTOGRAM_BUCKETS }, () => 0));
  });
});

describe("countAtOrAbove", () => {
  const byImportance = importanceCounts([0, 19, 20, 20, 29.5, 38, 100]);
  it.each([
    [0, 7],
    [20, 5],
    [21, 3],
    [29, 3],
    [30, 2],
    [100, 1],
  ])("keeps the headlines at importance %i or more: %i", (minimum, count) => {
    expect(countAtOrAbove(byImportance, minimum)).toBe(count);
  });
});
