import { describe, expect, it } from "vitest";
import { staleCandleMinutes } from "./stale-candle";

const READ_AT = "2026-12-08T19:27:37.000Z";
const at = (time: string) => Date.parse(time) / 1000;

describe("staleCandleMinutes", () => {
  it.each([
    [
      "the 1m series of the issue: the newest candle is 53 min old, the limit 15 min",
      "2026-12-08T18:34:00.000Z",
      900,
      53,
    ],
    ["a candle exactly at the limit is not stale", "2026-12-08T19:12:37.000Z", 900, null],
    ["one second past the limit is stale", "2026-12-08T19:12:36.000Z", 900, 15],
    ["the current 1h candle (opened 27 min ago) is fresh", "2026-12-08T19:00:00.000Z", 10_800, null],
    ["the 1h candle before it, 87 min old, is within three candles", "2026-12-08T18:00:00.000Z", 10_800, null],
    ["a 1h series four hours behind is stale", "2026-12-08T15:00:00.000Z", 10_800, 267],
  ])("%s", (_name, newest, limitSeconds, expected) => {
    expect(staleCandleMinutes(at(newest), READ_AT, limitSeconds)).toBe(expected);
  });
});
