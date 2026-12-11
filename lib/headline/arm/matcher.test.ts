import { describe, expect, it } from "vitest";
import { advanceCursor, matchNews, rejectionReason, type MatchableNews } from "./matcher";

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

describe("polls that read back over the lookback", () => {
  it("match an item that Angler shows late, and trigger once on an item that two polls serve", () => {
    const seen = new Set<number>();
    const poll = (items: MatchableNews[]) => matchNews(items, { minImportance: 70, sinceMs: SINCE, seen });
    const quiet = item(1, { importanceScore: 5, ingestedAt: "2026-12-08T10:00:05.000Z" });
    const shownLate = item(2, { ingestedAt: "2026-12-08T10:00:03.000Z" });

    expect(poll([quiet])).toEqual([]);
    const [first] = poll([quiet, shownLate]);
    expect(first?.id).toBe(2);
    seen.add(2);
    expect(poll([quiet, shownLate])).toEqual([]);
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

describe("rejectionReason", () => {
  const query = { minImportance: 70, sinceMs: SINCE, seen: new Set([9]) };

  it.each([
    ["a match", item(1), null],
    ["an item below the minimum importance", item(2, { importanceScore: 22 }), "importance 22 under 70"],
    [
      "an item ingested before arming",
      item(3, { ingestedAt: "2026-12-08T09:59:59.000Z" }),
      "ingested before you armed",
    ],
    ["a late item", item(4, { late: true }), "read by Angler long after publication"],
    ["an item that already triggered", item(9), "already checked"],
  ])("says why %s does not trigger", (_name, news, reason) => {
    expect(rejectionReason(news, query)).toBe(reason);
    expect(matchNews([news], query).length === 1).toBe(reason === null);
  });
});
