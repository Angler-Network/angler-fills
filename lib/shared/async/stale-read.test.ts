import { expect, it } from "vitest";
import { newestRead, staleAgeSeconds } from "./stale-read";

const RECEIVED = Date.parse("2026-12-11T21:13:31Z");
const NOW = RECEIVED;

function seen(
  readAt: string,
  more: { servedAt?: string; mode?: "live" | "demo"; cacheSeconds?: number | null; receivedAt?: number } = {},
) {
  const { receivedAt = RECEIVED, ...rest } = more;
  return { provenance: { readAt, mode: "live" as const, cacheSeconds: 60, ...rest }, receivedAt };
}

it.each([
  ["a read of 5 h ago, cache 60 s", seen("2026-12-11T16:01:21Z", { servedAt: "2026-12-11T21:13:31Z" }), 18_730],
  ["a read just over twice the cache time", seen("2026-12-11T21:11:30Z", { servedAt: "2026-12-11T21:13:31Z" }), 121],
  ["a read exactly twice the cache time", seen("2026-12-11T21:11:31Z", { servedAt: "2026-12-11T21:13:31Z" }), null],
  ["a read of 3 s ago", seen("2026-12-11T21:13:28Z", { servedAt: "2026-12-11T21:13:31Z" }), null],
  ["a recording, however old", seen("2026-12-08T13:06:35Z", { mode: "demo", cacheSeconds: null }), null],
  ["a read with the cache off", seen("2026-12-11T16:01:21Z", { cacheSeconds: 0 }), null],
  // The browser's clock is 40 s ahead: the server's clock says the figures were 20 s old when it answered.
  [
    "a read of 20 s on the server's clock, in a browser whose clock is 40 s ahead",
    seen("2026-12-11T21:13:11Z", { servedAt: "2026-12-11T21:13:31Z", receivedAt: RECEIVED + 40_000 }),
    null,
  ],
])("says how stale %s is", (_name, input, expected) => {
  expect(staleAgeSeconds(input, input.receivedAt)).toBe(expected);
});

it("adds the time since the answer arrived to the age it had when the server answered", () => {
  const answer = seen("2026-12-11T21:12:51Z", { servedAt: "2026-12-11T21:13:31Z" });
  expect(staleAgeSeconds(answer, NOW)).toBeNull();
  expect(staleAgeSeconds(answer, NOW + 90_000)).toBe(130);
});

it("takes the newest of the reads on a page", () => {
  const pools = seen("2026-12-11T21:00:00Z");
  const candles = seen("2026-12-11T21:12:00Z");
  expect(newestRead([pools, undefined, candles])).toBe(candles);
  expect(newestRead([undefined])).toBeUndefined();
});
