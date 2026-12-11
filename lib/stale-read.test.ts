import { expect, it } from "vitest";
import { newestRead, staleAgeSeconds } from "./stale-read";

const NOW = Date.parse("2026-12-11T21:13:31Z");
const read = (readAt: string, overrides: { mode?: "live" | "demo"; cacheSeconds?: number | null } = {}) => ({
  readAt,
  mode: "live" as const,
  cacheSeconds: 60,
  ...overrides,
});

it.each([
  ["a read of 5 h ago, cache 60 s", read("2026-12-11T16:01:21Z"), 18_730],
  ["a read just over twice the cache time", read("2026-12-11T21:11:30Z"), 121],
  ["a read exactly twice the cache time", read("2026-12-11T21:11:31Z"), null],
  ["a read of 3 s ago", read("2026-12-11T21:13:28Z"), null],
  ["a recording, however old", read("2026-12-08T13:06:35Z", { mode: "demo", cacheSeconds: null }), null],
  ["a read with the cache off", read("2026-12-11T16:01:21Z", { cacheSeconds: 0 }), null],
  ["a read time after the clock of the browser", read("2026-12-11T21:14:00Z"), null],
])("says how stale %s is", (_name, input, expected) => {
  expect(staleAgeSeconds(input, NOW)).toBe(expected);
});

it("takes the newest of the reads on a page", () => {
  const pools = read("2026-12-11T21:00:00Z");
  const candles = read("2026-12-11T21:12:00Z");
  expect(newestRead([pools, undefined, candles])).toBe(candles);
  expect(newestRead([undefined])).toBeUndefined();
});
