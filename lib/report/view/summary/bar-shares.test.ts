import { describe, expect, it } from "vitest";
import { barPercents } from "./bar-shares";
import { formatUtcIso, formatUtcMinute, formatUtcSecond } from "../../../shared/format-time";

describe("barPercents", () => {
  it("scales by the largest absolute cost, so a gain gets a bar as long as its size", () => {
    expect(barPercents(["10", "2.5", "-5", "0"])).toEqual(["100.0", "25.0", "50.0", "0.0"]);
  });

  it("gives empty bars when nothing cost anything", () => {
    expect(barPercents(["0", "0"])).toEqual(["0", "0"]);
    expect(barPercents([])).toEqual([]);
  });
});

describe("UTC time", () => {
  it("prints a fixed UTC text", () => {
    const seconds = Date.UTC(2026, 11, 8, 12, 0, 30) / 1000;
    expect(formatUtcSecond(seconds)).toBe("8 Dec 2026, 12:00:30 UTC");
    expect(formatUtcMinute(seconds)).toBe("8 Dec 2026, 12:00 UTC");
    expect(formatUtcIso("2026-11-09T12:00")).toBe("9 Nov 2026, 12:00 UTC");
    expect(formatUtcIso("2026-12-08T12:00:00.000Z")).toBe("8 Dec 2026, 12:00 UTC");
  });
});
