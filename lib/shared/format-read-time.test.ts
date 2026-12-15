import { describe, expect, it } from "vitest";
import { cacheText, chipTimeText, readTimeText } from "./format-read-time";
import { readAgeSeconds } from "./async/stale-read";

const READ_AT = "2026-12-08T15:03:15.000Z";
const at = (seconds: number) => Date.parse(READ_AT) + seconds * 1000;

describe("readTimeText", () => {
  it.each([
    [0, "read 15:03:15 UTC (0s ago)"],
    [12, "read 15:03:15 UTC (12s ago)"],
    [125, "read 15:03:15 UTC (2m ago)"],
    // The browser's clock is behind the server's: no age is shown, never "0s ago".
    [-4, "read 15:03:15 UTC"],
  ])("a live read, %i s later", (later, text) => {
    expect(readTimeText({ readAt: READ_AT, mode: "live" }, at(later))).toBe(text);
  });

  it("gives both ends when the figures were read at different times, and the age of the oldest", () => {
    const read = { readAt: READ_AT, newestReadAt: "2026-12-08T15:04:00.000Z", mode: "live" } as const;
    expect(readTimeText(read, at(125))).toBe("read 15:03:15 to 15:04:00 UTC (oldest 2m ago)");
    expect(readTimeText({ ...read, newestReadAt: "2026-12-08T15:03:15.600Z" }, at(12))).toBe(
      "read 15:03:15 UTC (12s ago)",
    );
  });

  it("says a recording was recorded, with its date, and never counts its age", () => {
    expect(readTimeText({ readAt: READ_AT, mode: "demo" }, at(86_400 * 3))).toBe("recorded 8 Dec 2026, 15:03:15 UTC");
  });
});

describe("cacheText", () => {
  it.each([
    [45, "cache up to 45s"],
    [60, "cache up to 1m"],
    [86_400, "cache up to 1d"],
    [null, null],
  ])("%s", (seconds, text) => {
    expect(cacheText(seconds)).toBe(text);
  });
});

describe("chipTimeText", () => {
  it.each([
    ["live", 12, "12s ago"],
    ["live", 125, "2m ago"],
    ["demo", 86_400 * 3, "recorded 8 Dec 2026, 15:03 UTC"],
  ] as const)("a %s read of age %i s", (mode, age, text) => {
    expect(chipTimeText({ readAt: READ_AT, mode }, age)).toBe(text);
  });

  it("takes its age from the server's clock, so a browser clock 10 minutes ahead does not age a fresh read", () => {
    const seen = {
      provenance: { readAt: READ_AT, servedAt: "2026-12-08T15:03:17.000Z", mode: "live", cacheSeconds: 60 },
      receivedAt: at(600),
    } as const;
    expect(chipTimeText(seen.provenance, readAgeSeconds(seen, at(603)))).toBe("5s ago");
  });
});
