import { describe, expect, it } from "vitest";
import { OHLCV_MAX_LIMIT, windowMinutes } from "@/lib/coingecko/endpoints/ohlcv";
import { HOLDING_MINUTES_MAX } from "@/lib/headline/types";
import { SECONDS_PER_MINUTE } from "@/lib/shared/time";
import { newestWindows, planHeadlineWindows } from "./candle-windows";

const GAP = 15;
const MARGIN = 30;
const HOUR = 3600;
const NOON = 1_780_000_000 - (1_780_000_000 % SECONDS_PER_MINUTE);

describe("planHeadlineWindows", () => {
  it("covers the margin before a headline and the entry, the longest hold, the exit and the margin after it", () => {
    const [window, ...rest] = planHeadlineWindows([NOON], GAP, MARGIN);
    expect(rest).toEqual([]);
    const { first, last } = windowMinutes(window as NonNullable<typeof window>);
    expect(first).toBe(NOON - MARGIN * SECONDS_PER_MINUTE);
    expect(last).toBe(NOON + (GAP + HOLDING_MINUTES_MAX + GAP + MARGIN) * SECONDS_PER_MINUTE);
  });

  it.each([
    ["two headlines an hour apart share a call", [NOON, NOON + HOUR], 1],
    ["two headlines a day apart need two", [NOON, NOON + 24 * HOUR], 2],
    ["the same minute twice is one", [NOON, NOON + 20], 1],
  ])("%s", (_name, times, windows) => {
    const planned = planHeadlineWindows(times, GAP, MARGIN);
    expect(planned).toHaveLength(windows);
    for (const { limit } of planned) expect(limit).toBeLessThanOrEqual(OHLCV_MAX_LIMIT);
  });
});

describe("newestWindows", () => {
  it("keeps the newest windows and drops the older ones when the call budget is short", () => {
    const planned = planHeadlineWindows([NOON, NOON + 24 * HOUR, NOON + 48 * HOUR], GAP, MARGIN);
    const kept = newestWindows(planned, 2);
    expect(kept.map((window) => window.beforeTimestamp)).toEqual(
      planned
        .map((window) => window.beforeTimestamp)
        .slice(1)
        .reverse(),
    );
  });
});
