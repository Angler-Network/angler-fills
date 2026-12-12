import { describe, expect, it } from "vitest";
import { bucketCounts, HISTOGRAM_BUCKETS } from "./profile";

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
