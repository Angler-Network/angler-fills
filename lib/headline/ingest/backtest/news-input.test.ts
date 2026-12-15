import { describe, expect, it } from "vitest";
import type { NewsItem } from "@/lib/angler/news/news";
import { toNewsInput } from "./news-input";

function item(overrides: Partial<NewsItem> = {}): NewsItem {
  return {
    id: 42,
    sourceId: 1,
    title: "A headline",
    url: undefined,
    importanceScore: 80,
    coins: ["JUP"],
    coinEntities: [],
    equityEntities: [],
    summary: undefined,
    publishedAt: "2026-12-08T10:00:00Z",
    ingestedAt: "2026-12-08T10:00:07Z",
    late: false,
    ...overrides,
  };
}

describe("toNewsInput", () => {
  it("takes the ingest time, never the publication time, in unix seconds", () => {
    expect(toNewsInput(item())).toEqual({
      id: "42",
      ingestedAt: Date.parse("2026-12-08T10:00:07Z") / 1000,
      importanceScore: 80,
      late: false,
    });
  });

  it("rounds a fractional second up, so a candle that opened before the app knew the news is not an entry", () => {
    expect(toNewsInput(item({ ingestedAt: "2026-12-08T10:00:07.250Z" })).ingestedAt).toBe(
      Date.parse("2026-12-08T10:00:08Z") / 1000,
    );
  });

  it("keeps the late flag and turns the numeric id into text", () => {
    expect(toNewsInput(item({ late: true, id: 9 }))).toMatchObject({ id: "9", late: true });
  });
});
