import { describe, expect, it } from "vitest";
import { advanceCursor, matchNews, type MatchableNews } from "./matcher";

const SINCE = Date.parse("2026-12-08T10:00:00.000Z");

function item(id: number, overrides: Partial<MatchableNews> = {}): MatchableNews {
  return { id, importanceScore: 80, ingestedAt: "2026-12-08T10:00:30.000Z", late: false, ...overrides };
}

function matched(items: MatchableNews[], seen: number[] = []): number[] {
  return matchNews(items, { minImportance: 70, sinceMs: SINCE, seen: new Set(seen) }).map((found) => found.id);
}

describe("matchNews", () => {
  it.each([
    ["importance at the minimum", item(1, { importanceScore: 70 }), true],
    ["importance below the minimum", item(2, { importanceScore: 69 }), false],
    ["a late item, however important", item(3, { late: true, importanceScore: 100 }), false],
    ["ingested at the cursor", item(4, { ingestedAt: "2026-12-08T10:00:00.000Z" }), true],
    ["ingested a millisecond before the cursor", item(5, { ingestedAt: "2026-12-08T09:59:59.999Z" }), false],
  ])("%s", (_name, candidate, expected) => {
    expect(matched([candidate]).includes(candidate.id)).toBe(expected);
  });

  it("does not trigger twice on an item that was seen", () => {
    expect(matched([item(1), item(2)], [1])).toEqual([2]);
  });

  it("orders by the time Angler read the items, then by id", () => {
    const items = [
      item(9, { ingestedAt: "2026-12-08T10:02:00.000Z" }),
      item(8, { ingestedAt: "2026-12-08T10:01:00.000Z" }),
      item(7, { ingestedAt: "2026-12-08T10:01:00.000Z" }),
    ];
    expect(matched(items)).toEqual([7, 8, 9]);
  });
});

describe("advanceCursor", () => {
  it("moves to the newest ingest of any item, important or not, and never back", () => {
    const quiet = item(1, { importanceScore: 3, late: true, ingestedAt: "2026-12-08T10:05:00.000Z" });
    expect(advanceCursor(SINCE, [item(2), quiet])).toBe(Date.parse("2026-12-08T10:05:00.000Z"));
    expect(advanceCursor(SINCE, [item(3, { ingestedAt: "2026-12-08T09:00:00.000Z" })])).toBe(SINCE);
    expect(advanceCursor(SINCE, [])).toBe(SINCE);
  });
});
