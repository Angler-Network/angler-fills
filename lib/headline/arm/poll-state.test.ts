import { describe, expect, it } from "vitest";
import type { Provenance } from "@/lib/provenance";
import { NOT_POLLED, pollAnswered, pollFailed } from "./poll-state";

const read = (readAt: string): Provenance => ({
  source: "Angler news /v1/news",
  endpoint: "/v1/news",
  readAt,
  mode: "live",
  cacheSeconds: null,
});
const HEADLINE = {
  id: 1,
  title: "A headline",
  url: null,
  importanceScore: 22,
  publishedAt: "2026-12-08T15:00:20.000Z",
  ingestedAt: "2026-12-08T15:00:25.000Z",
  late: false,
};
const FIRST = { cursor: "2026-12-08T15:00:00.000Z", truncated: false, provenance: null, recent: [] };
const SECOND = {
  cursor: "2026-12-08T15:00:30.000Z",
  truncated: true,
  provenance: read("2026-12-08T15:00:30.000Z"),
  recent: [HEADLINE],
};
const THIRD = {
  cursor: "2026-12-08T15:01:00.000Z",
  truncated: false,
  provenance: read("2026-12-08T15:01:00.000Z"),
  recent: [HEADLINE],
};

describe("the state of a news poll", () => {
  it("counts the polls, keeps the time of arming from the first and shows a news source only from a poll that read news", () => {
    const first = pollAnswered(NOT_POLLED, FIRST, 1_000);
    expect(first).toEqual({
      lastPollAt: 1_000,
      error: null,
      truncated: false,
      polls: 1,
      after: "2026-12-08T15:00:00.000Z",
      read: null,
      nextPollAt: null,
      recent: [],
    });

    const second = pollAnswered(first, SECOND, 2_000);
    expect(second).toMatchObject({ polls: 2, after: FIRST.cursor, truncated: true, read: SECOND.provenance });

    const third = pollAnswered(second, THIRD, 3_000);
    expect(third).toMatchObject({ polls: 3, after: FIRST.cursor, truncated: false, read: THIRD.provenance });
    expect(pollAnswered(third, { ...FIRST, cursor: "later" }, 4_000).read).toBe(THIRD.provenance);
    expect(pollAnswered(third, { ...FIRST, cursor: "later" }, 4_000).recent).toEqual([HEADLINE]);
  });

  it("keeps the count, the time of arming and the last source when a poll fails, and clears the reason on the next answer", () => {
    const second = pollAnswered(pollAnswered(NOT_POLLED, FIRST, 1_000), SECOND, 2_000);
    const failed = pollFailed(second, "Could not read the news.");
    expect(failed).toEqual({ ...second, error: "Could not read the news." });
    expect(pollAnswered(failed, THIRD, 3_000)).toMatchObject({ polls: 3, error: null, read: THIRD.provenance });
  });

  it("has no source and no count when the first poll fails", () => {
    expect(pollFailed(NOT_POLLED, "Could not read the news.")).toEqual({
      ...NOT_POLLED,
      error: "Could not read the news.",
    });
  });
});
