import { describe, expect, it } from "vitest";
import { formatAge } from "./format-age";

describe("formatAge", () => {
  it.each([
    [-5, "0 s ago"],
    [0, "0 s ago"],
    [59, "59 s ago"],
    [60, "1 min ago"],
    [3599, "59 min ago"],
    [3600, "1 h ago"],
    [86399, "23 h ago"],
    [86400, "1 d ago"],
    [172800 + 5, "2 d ago"],
  ])("says %i seconds as %s", (seconds, text) => {
    expect(formatAge(seconds)).toBe(text);
  });
});
