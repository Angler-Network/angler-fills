import { describe, expect, it } from "vitest";
import { MS_PER_MINUTE } from "@/lib/shared/time";
import { inUtcHours, nextRefreshDelayMs, refreshEveryMs } from "./keep-warm-schedule";

const HOURS = { from: 5, to: 10 };
const at = (time: string) => new Date(`2026-12-14T${time}Z`);
const EVERY_MS = 15 * MS_PER_MINUTE;

describe("inUtcHours", () => {
  it.each([
    ["04:59:59", false],
    ["05:00:00", true],
    ["07:30:00", true],
    ["09:59:59", true],
    ["10:00:00", false],
    ["23:00:00", false],
  ])("at %s UTC is %s for 5-10", (time, expected) => {
    expect(inUtcHours(at(time), HOURS)).toBe(expected);
  });

  it("reads the hour in UTC, whatever the offset the time was written with", () => {
    expect(inUtcHours(new Date("2026-12-14T08:30:00+03:00"), HOURS)).toBe(true);
    expect(inUtcHours(new Date("2026-12-14T08:30:00-03:00"), HOURS)).toBe(false);
  });
});

describe("nextRefreshDelayMs", () => {
  it.each([
    ["within the hours: the refresh interval", "06:00:00", EVERY_MS],
    ["the last minute within: the interval, the next tick finds the hours over", "09:59:00", EVERY_MS],
    ["before the hours: until they start today", "04:30:00", 30 * MS_PER_MINUTE],
    ["at the end of the hours: until they start tomorrow", "10:00:00", 19 * 60 * MS_PER_MINUTE],
    ["late in the day: until they start tomorrow", "23:45:00", (5 * 60 + 15) * MS_PER_MINUTE],
  ])("%s", (_case, time, expected) => {
    expect(nextRefreshDelayMs(at(time), EVERY_MS, HOURS)).toBe(expected);
  });

  it("starts on the hour after a day of ticks: the first tick of the hours lands at their start", () => {
    let now = at("10:00:00").getTime();
    const ticks: string[] = [];
    for (let tick = 0; tick < 4; tick += 1) {
      const date = new Date(now);
      if (inUtcHours(date, HOURS)) ticks.push(date.toISOString());
      now += nextRefreshDelayMs(date, EVERY_MS, HOURS);
    }
    expect(ticks).toEqual(["2026-12-15T05:00:00.000Z", "2026-12-15T05:15:00.000Z", "2026-12-15T05:30:00.000Z"]);
  });
});

describe("refreshEveryMs", () => {
  it.each([
    ["the backtest's 1800 s", 1800, 15 * MS_PER_MINUTE],
    ["the Coingecko answers' 60 s", 60, 30_000],
  ])("refreshes %s at half its life, before it expires", (_case, cacheSeconds, expected) => {
    expect(refreshEveryMs(cacheSeconds)).toBe(expected);
  });
});
