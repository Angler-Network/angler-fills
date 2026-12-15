import { describe, expect, it } from "vitest";
import { parseDecimal } from "@/lib/shared/money";
import { spreadOf } from "./stats";

const spread = (...values: string[]) => spreadOf(values.map(parseDecimal));

describe("spreadOf", () => {
  it.each([
    ["no value", [], { n: 0, median: null, q1: null, q3: null }],
    ["one value", ["7"], { n: 1, median: "7", q1: "7", q3: "7" }],
    ["an odd count", ["9", "1", "5"], { n: 3, median: "5", q1: "3", q3: "7" }],
    [
      "an even count, between the two middle ones",
      ["4", "1", "3", "2"],
      { n: 4, median: "2.5", q1: "1.75", q3: "3.25" },
    ],
    ["negative moves", ["-10", "-30", "-20"], { n: 3, median: "-20", q1: "-25", q3: "-15" }],
  ])("gives median and quartiles for %s, in any order", (_name, values, expected) => {
    expect(spread(...values)).toEqual(expected);
    expect(spread(...[...values].reverse())).toEqual(expected);
  });
});
