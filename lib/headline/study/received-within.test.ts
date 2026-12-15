import { describe, expect, it } from "vitest";
import { BPS_SCALE, parseDecimal } from "@/lib/shared/money";
import type { TradeResult } from "@/lib/headline/types";
import { lagSecondsOf, receivedWithin } from "./received-within";
import { spreadOf } from "./stats";

const PUBLISHED = "2026-08-18T13:20:21Z";
const THRESHOLDS = [60, 300, 3600];

type Case = {
  id: string;
  status: TradeResult["status"];
  grossReturn?: string;
  ingestedAt?: string;
  publishedAt?: string;
};

const trade = ({ id, status, grossReturn = "0" }: Case) =>
  ({ status, newsId: id, ingestedAt: 0, importanceScore: 50, grossReturn }) as unknown as TradeResult;

function run(cases: readonly Case[]) {
  const articles = Object.fromEntries(
    cases.flatMap(({ id, ingestedAt, publishedAt = PUBLISHED }) =>
      ingestedAt === undefined ? [] : [[id, { publishedAt, ingestedAt }]],
    ),
  );
  return receivedWithin(cases.map(trade), articles, THRESHOLDS);
}

describe("lagSecondsOf", () => {
  it.each([
    ["whole seconds", "2026-08-18T13:21:21Z", "60"],
    ["every fractional digit kept", "2026-08-18T20:09:47.333231Z", "24566.333231"],
    ["an offset", "2026-08-18T15:21:21.5+02:00", "60.5"],
    ["received before publication", "2026-08-18T13:20:20Z", "-1"],
  ])("%s", (_, ingestedAt, seconds) => {
    expect(lagSecondsOf({ publishedAt: PUBLISHED, ingestedAt })?.toString()).toBe(seconds);
  });

  it("has no lag without a usable time", () => {
    expect(lagSecondsOf(undefined)).toBeNull();
    expect(lagSecondsOf({ publishedAt: "", ingestedAt: PUBLISHED })).toBeNull();
  });
});

describe("receivedWithin", () => {
  const cases: Case[] = [
    { id: "at-60", status: "taken", grossReturn: "0.001", ingestedAt: "2026-08-18T13:21:21Z" },
    { id: "just-over-60", status: "blocked_by_cost", grossReturn: "-0.002", ingestedAt: "2026-08-18T13:21:21.000001Z" },
    { id: "at-300", status: "blocked_no_edge", grossReturn: "0.0035", ingestedAt: "2026-08-18T13:25:21Z" },
    { id: "hours", status: "taken", grossReturn: "0.01", ingestedAt: "2026-08-18T20:09:47.333231Z" },
    { id: "negative", status: "taken", grossReturn: "0.5", ingestedAt: "2026-08-18T13:20:00Z" },
    { id: "no-article", status: "taken", grossReturn: "-0.5" },
    { id: "late", status: "skipped_late", ingestedAt: "2026-08-19T00:00:00Z" },
    { id: "no-price", status: "no_price", ingestedAt: "2026-08-18T13:20:30Z" },
  ];
  const view = run(cases);

  it.each([
    [null, ["at-60", "just-over-60", "at-300", "hours", "negative", "no-article"], 2],
    [60, ["at-60"], 0],
    [300, ["at-60", "just-over-60", "at-300"], 2],
    [3600, ["at-60", "just-over-60", "at-300"], 2],
  ])("within %s s keeps %j, a lag equal to the threshold counted in", (within, kept, blocked) => {
    const row = view.rows.find((item) => item.withinSeconds === within);
    const bps = cases
      .filter(({ id }) => kept.includes(id))
      .map(({ grossReturn = "0" }) => parseDecimal(grossReturn).times(BPS_SCALE));
    expect(row).toEqual({ withinSeconds: within, n: kept.length, medianBps: spreadOf(bps).median, blocked });
  });

  it("counts the headlines with no time, a negative lag or the late flag apart, and names the slowest", () => {
    expect(view).toMatchObject({ compared: 6, noPublishedTime: 1, negativeLag: 1, late: 1 });
    expect(view.slowest).toEqual({
      newsId: "hours",
      publishedAt: PUBLISHED,
      ingestedAt: "2026-08-18T20:09:47.333231Z",
      lagSeconds: "24566.333231",
    });
  });

  it("has an empty Any row and no example without a priced headline", () => {
    expect(run([{ id: "late", status: "skipped_late" }])).toMatchObject({
      compared: 0,
      rows: [{ withinSeconds: null, n: 0, medianBps: null, blocked: 0 }, { n: 0 }, { n: 0 }, { n: 0 }],
      slowest: null,
    });
  });
});
