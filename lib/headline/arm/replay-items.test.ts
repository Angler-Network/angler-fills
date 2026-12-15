import { expect, it } from "vitest";
import type { BacktestResponse } from "@/lib/headline/schema/api";
import { replayHeadlines } from "./replay-items";

const article = (title: string, ingestedAt: string) => ({
  title,
  url: null,
  importanceScore: 70,
  publishedAt: "2026-12-01T10:00:00.000Z",
  ingestedAt,
});

it("lists the headlines that gave a trade, newest ingest first, and none that was skipped", () => {
  const response = {
    articles: {
      "1": article("old", "2026-12-01T10:00:05.000Z"),
      "2": article("new", "2026-12-03T10:00:05.000Z"),
      "3": article("late", "2026-12-05T10:00:05.000Z"),
      "4": article("overlap", "2026-12-06T10:00:05.000Z"),
    },
    result: {
      trades: [
        { status: "taken", newsId: "1" },
        { status: "blocked_by_cost", newsId: "2" },
        { status: "skipped_late", newsId: "3" },
        { status: "skipped_overlap", newsId: "4" },
        { status: "no_price", newsId: "9" },
      ],
    },
  } as unknown as BacktestResponse;
  expect(replayHeadlines(response).map(({ id, title, late }) => ({ id, title, late }))).toEqual([
    { id: 2, title: "new", late: false },
    { id: 1, title: "old", late: false },
  ]);
});
