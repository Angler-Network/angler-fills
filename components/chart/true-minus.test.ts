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
  ])("writes %s as it should read", (_name, text, expected) => {
    expect(trueMinus(text)).toBe(expected);
  });
});
