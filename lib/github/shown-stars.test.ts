import { describe, expect, it } from "vitest";
import { shownStars } from "./shown-stars";

describe("shownStars", () => {
  it.each([
    ["an unknown count", null, null],
    ["no star yet", 0, null],
    ["one star", 1, 1],
    ["many stars", 1234, 1234],
  ])("prints %s as %s", (_name, stars, expected) => {
    expect(shownStars(stars)).toBe(expected);
  });
});
