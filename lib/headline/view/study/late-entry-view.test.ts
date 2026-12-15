import { describe, expect, it } from "vitest";
import type { LateEntry } from "@/lib/headline/study/late-entry-schema";
import { MINUS } from "@/lib/shared/format";
import { lateEntryView, lateRowView, signedBps } from "./late-entry-view";

const T = Date.UTC(2026, 11, 8, 12, 0, 0) / 1000;
const point = (minutes: number, price: string) => ({ candleTime: T + minutes * 60, price });

const late = (overrides: Partial<LateEntry> = {}): LateEntry => ({
  delayMinutes: 5,
  priced: 33,
  blocked: 33,
  compared: 29,
  excluded: {
    n: 4,
    items: [
      { newsId: "a", reason: "no_candle" },
      { newsId: "b", reason: "no_candle" },
      { newsId: "c", reason: "no_candle" },
      { newsId: "d", reason: "no_candle" },
    ],
  },
  readToFirstCloseSeconds: { n: 33, median: "105", max: 278 },
  medianAtReceiptBps: "3.2728",
  medianLateBps: "-23.0108",
  differenceOfMediansBps: "-26.2836",
  flipped: 7,
  rows: [],
  ...overrides,
});

describe("lateEntryView", () => {
  it("names the counts, the medians and their difference with their signs", () => {
    const view = lateEntryView(late(), "JUP", 60);
    expect(view.scenarios.map(({ label, median }) => [label, median])).toEqual([
      ["First eligible close", "+0.03% (3.3 bps)"],
      ["+5 min", `${MINUS}0.23% (${MINUS}23 bps)`],
    ]);
    expect(view.compared).toBe("JUP: 29 of 33 headlines compared");
    expect(view.difference).toBe(`Difference of the medians: ${MINUS}0.26% (${MINUS}26.3 bps)`);
    expect(view.flipped).toBe("7 of 29 changed sign");
    expect(view.excluded).toBe("4 headlines left out of both groups: 4 with no candle exactly 5 min after the entry.");
    expect(view.blocked).toBe("33 of 33 blocked by the rule");
    expect(view.limits).toContain("held 5 minutes less than the entry at the first eligible close");
  });

  it.each([
    {
      name: "a whole median",
      seconds: { n: 33, median: "105", max: 278 },
      text: "Angler read the news a median 105 s before the first eligible close (longest 278 s, 33 headlines).",
    },
    {
      name: "a half-second median of an even count",
      seconds: { n: 2, median: "104.5", max: 105 },
      text: "Angler read the news a median 104.5 s before the first eligible close (longest 105 s, 2 headlines).",
    },
    {
      name: "one headline",
      seconds: { n: 1, median: "113", max: 113 },
      text: "Angler read the news a median 113 s before the first eligible close (longest 113 s, 1 headline).",
    },
    { name: "no priced headline", seconds: { n: 0, median: null, max: null }, text: null },
  ])("says when Angler read the news against the first eligible close: $name", ({ seconds, text }) => {
    expect(lateEntryView(late({ readToFirstCloseSeconds: seconds }), "JUP", 60).readDelay).toBe(text);
  });

  it.each([
    [
      60,
      "Target hold 60 min: the exit is the close of the first candle that opens at or after the entry candle + 60 min.",
    ],
    [
      15,
      "Target hold 15 min: the exit is the close of the first candle that opens at or after the entry candle + 15 min.",
    ],
  ])("names the rule's target hold of %i min, not the held time", (holdingMinutes, text) => {
    const view = lateEntryView(late(), "JUP", holdingMinutes);
    expect(view.exit).toBe(`Exit unchanged: the same candle in both. ${text}`);
    expect(view.scenarios[0].caption).toBe(
      "Median gross, entry at the close of the first candle that opens at or after Angler read the news",
    );
  });

  it.each([
    [
      "a late entry at the exit",
      {
        n: 2,
        items: [
          { newsId: "a", reason: "no_candle" as const },
          { newsId: "b", reason: "not_before_exit" as const },
        ],
      },
      "2 headlines left out of both groups: 1 with no candle exactly 5 min after the entry, 1 whose late entry is not before the exit.",
    ],
    ["none", { n: 0, items: [] }, "None left out: every headline has a candle exactly 5 min after the entry."],
  ])("says why headlines are left out: %s", (_name, excluded, text) => {
    expect(lateEntryView(late({ excluded }), "JUP", 60).excluded).toBe(text);
  });

  it("shows no figure and no difference when no headline is compared", () => {
    const view = lateEntryView(
      late({ compared: 0, medianAtReceiptBps: null, medianLateBps: null, differenceOfMediansBps: null }),
      "JUP",
      60,
    );
    expect(view.scenarios.map((scenario) => scenario.median)).toEqual(["none", "none"]);
    expect(view.difference).toBe("Difference of the medians: none");
  });
});

describe("signedBps", () => {
  it.each([
    ["12.34", "+0.12% (12.3 bps)"],
    ["-0.04", "0.00% (0 bps)"],
    ["0.04", "0.00% (0 bps)"],
    ["0", "0.00% (0 bps)"],
  ])("%s reads %s", (value, text) => {
    expect(signedBps(value)).toBe(text);
  });
});

describe("lateRowView", () => {
  it("gives each candle's start and exact close, and both gross moves", () => {
    const row = lateRowView({
      newsId: "n1",
      entry: point(0, "0.512345678901234"),
      late: point(5, "0.5"),
      exit: point(60, "0.55"),
      grossAtReceiptBps: "735.03",
      grossLateBps: "1000",
    });
    expect(row).toEqual({
      newsId: "n1",
      entry: "8 Dec 2026, 12:00 UTC · 0.512345678901",
      late: "8 Dec 2026, 12:05 UTC · 0.5",
      exit: "8 Dec 2026, 13:00 UTC · 0.55",
      grossFirstClose: "+7.35% (735 bps)",
      grossLate: "+10.00% (1000 bps)",
    });
  });
});
