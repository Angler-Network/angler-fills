import { describe, expect, it } from "vitest";
import { trueMinus } from "./true-minus";

describe("trueMinus", () => {
  it.each([
    ["the widget's bar change", "-0.11%", "−0.11%"],
    ["a negative price", "-1.25", "−1.25"],
    ["a positive change", "+0.60%", "+0.60%"],
    ["a figure with a minus already", "−0.11%", "−0.11%"],
    ["a word with a hyphen", "-a-b", "-a-b"],
    ["a label", "Vol", "Vol"],
    [
      "the chart's description for a screen reader",
      "Last: 0.2035 (-0.41%) at 2026-12-13 11:00 UTC, low -1.2",
      "Last: 0.2035 (\u22120.41%) at 2026-12-13 11:00 UTC, low \u22121.2",
    ],
  ])("writes %s as it should read", (_name, text, expected) => {
    expect(trueMinus(text)).toBe(expected);
  });
});
