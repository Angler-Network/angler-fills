import { describe, expect, it } from "vitest";
import { severityOf } from "./severity";

describe("severityOf", () => {
  it.each([
    [100, "breaking"],
    [80, "breaking"],
    [79, "important"],
    [60, "important"],
    [59, "notable"],
    [0, "notable"],
  ] as const)("reads importance %d as %s, as Angler News labels it", (importance, severity) => {
    expect(severityOf(importance)).toBe(severity);
  });
});
