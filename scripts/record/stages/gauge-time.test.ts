import { describe, expect, it } from "vitest";
import { assertWithinCandleReach, pickGaugeTime } from "./gauge-time";
import { at, news } from "../../../tests/support/gauge-helpers";

const iso = (minutes: number) => new Date(at(minutes) * 1000);
const params = { demoAgeMinutes: 15, horizonMinutes: 60 };
const token = (symbol: string, ingestedAt: number | null) => ({
  address: symbol,
  symbol,
  newest: ingestedAt === null ? null : news(1, { ingestedAt: iso(ingestedAt).toISOString() }),
});

describe("pickGaugeTime", () => {
  it("is the age after the ingest of the first demo token that has news", () => {
    const picked = pickGaugeTime([token("A", null), token("B", 100), token("C", 50)], iso(1000), params);
    expect(picked.at).toEqual(iso(115));
    expect(picked.pickedBy).toContain("B");
  });

  it("never lies after the recording, and falls back to the recording when no token has news", () => {
    expect(pickGaugeTime([token("A", 995)], iso(1000), params).at).toEqual(iso(1000));
    expect(pickGaugeTime([token("A", null)], iso(1000), params).at).toEqual(iso(1000));
  });

  it("takes the first token with news when the demo age is past the horizon for every token", () => {
    const picked = pickGaugeTime([token("A", 100), token("B", 50)], iso(1000), { ...params, demoAgeMinutes: 90 });
    expect(picked.at).toEqual(iso(190));
    expect(picked.pickedBy).toContain("A");
  });
});

describe("assertWithinCandleReach", () => {
  it("refuses a time older than the reach, with the reason", () => {
    const now = new Date("2026-12-08T00:00:00Z");
    expect(() => assertWithinCandleReach(new Date("2026-10-09T00:00:00Z"), now, 60)).not.toThrow();
    expect(() => assertWithinCandleReach(new Date("2026-10-08T23:59:00Z"), now, 60)).toThrow(/60 days/);
  });
});
