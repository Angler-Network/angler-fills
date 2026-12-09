import { describe, expect, it } from "vitest";
import { cacheText, readTimeText } from "./format-read-time";

const READ_AT = "2026-12-08T15:03:15.000Z";
const at = (seconds: number) => Date.parse(READ_AT) + seconds * 1000;

describe("readTimeText", () => {
  it.each([
    [0, "read 15:03:15 UTC (0 s ago)"],
    [12, "read 15:03:15 UTC (12 s ago)"],
    [125, "read 15:03:15 UTC (2 min ago)"],
    // The browser's clock is behind the server's: no age is shown, never "0 s ago".
    [-4, "read 15:03:15 UTC"],
  ])("a live read, %i s later", (later, text) => {
    expect(readTimeText({ readAt: READ_AT, mode: "live" }, at(later))).toBe(text);
  });

  it("gives both ends when the figures were read at different times, and the age of the oldest", () => {
    const read = { readAt: READ_AT, newestReadAt: "2026-12-08T15:04:00.000Z", mode: "live" } as const;
    expect(readTimeText(read, at(125))).toBe("read 15:03:15 to 15:04:00 UTC (oldest 2 min ago)");
    expect(readTimeText({ ...read, newestReadAt: "2026-12-08T15:03:15.600Z" }, at(12))).toBe(
      "read 15:03:15 UTC (12 s ago)",
    );
  });

  it("says a recording was recorded, with its date, and never counts its age", () => {
    expect(readTimeText({ readAt: READ_AT, mode: "demo" }, at(86_400 * 3))).toBe("recorded 2026-12-08 15:03:15 UTC");
  });
});

describe("cacheText", () => {
  it.each([
    [60, "cache up to 60 s"],
    [null, null],
  ])("%s", (seconds, text) => {
    expect(cacheText(seconds)).toBe(text);
  });
});
