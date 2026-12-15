import { describe, expect, it } from "vitest";
import type { ReceivedWithin } from "@/lib/headline/study/received-within";
import { apartText, keptText, lagText, slowestText, statusText, withinLabel } from "./received-within-view";

describe("received within view", () => {
  it.each([
    [null, "Any"],
    [45, "45 s"],
    [60, "60 s"],
    [300, "5 min"],
    [3600, "1 h"],
    [7200, "2 h"],
  ])("labels %s seconds %s", (seconds, label) => {
    expect(withinLabel(seconds)).toBe(label);
  });

  it.each([
    ["0.5", "0 s"],
    ["59.999", "59 s"],
    ["60", "1 min 0 s"],
    ["3600", "1 h 0 min 0 s"],
    ["24566.333231", "6 h 49 min 26 s"],
  ])("writes a lag of %s s as %s", (seconds, text) => {
    expect(lagText(seconds)).toBe(text);
  });

  const row = { withinSeconds: 60, n: 15, medianBps: "3.2700", blocked: 4 };

  it("says what the figure is and is not", () => {
    expect(keptText(row, 33)).toBe("15 of 33 headlines received within 60 s");
    expect(keptText({ ...row, withinSeconds: null }, 33)).toBe("15 of 33 headlines, any lag");
    expect(statusText(row)).toBe("Gross · historical · 0 executed · the rule blocked 4 of these 15");
  });

  it("names the headlines counted apart and the slowest one with both UTC times", () => {
    const view = { noPublishedTime: 0, negativeLag: 2, late: 1 } as ReceivedWithin;
    expect(apartText(view)).toBe(
      "0 headlines with no publication time and 2 received before the stated publication time: both are in Any only, never in a threshold row. Late flag: 1 headline of the rule reached the app too late to trade; the backtest skips them, so none is compared here.",
    );
    expect(
      slowestText({
        newsId: "92034",
        publishedAt: "2026-08-18T13:20:21Z",
        ingestedAt: "2026-08-18T20:09:47.333231Z",
        lagSeconds: "24566.333231",
      }),
    ).toBe(
      "published 18 Aug 2026, 13:20:21 UTC, received 18 Aug 2026, 20:09:47 UTC: lag 6 h 49 min 26 s (24566.333231 s).",
    );
  });
});
