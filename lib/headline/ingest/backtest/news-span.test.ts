import { describe, expect, it } from "vitest";
import type { NewsItem } from "@/lib/angler/news/news";
import { articlesById, splitByCandleSpan } from "./news-span";

function item(id: number, ingestedAt: string, title = `Headline ${id}`): NewsItem {
  return {
    id,
    sourceId: undefined,
    title,
    url: undefined,
    importanceScore: 80,
    coins: [],
    coinEntities: [],
    equityEntities: [],
    summary: undefined,
    publishedAt: ingestedAt,
    ingestedAt,
    late: false,
  };
}

const unix = (iso: string) => Date.parse(iso) / 1000;

describe("splitByCandleSpan", () => {
  const items = [item(1, "2026-12-01T00:00:00Z"), item(2, "2026-12-06T10:00:00Z"), item(3, "2026-12-07T00:00:00Z")];

  it("counts the items ingested before the oldest candle once and passes the others on", () => {
    const { inside, before } = splitByCandleSpan(items, unix("2026-12-06T10:00:00Z"));
    expect(inside.map((entry) => entry.id)).toEqual([2, 3]);
    expect(before).toBe(1);
  });

  it("counts every item as before when there is no candle", () => {
    expect(splitByCandleSpan(items, null)).toEqual({ inside: [], before: 3 });
  });
});

describe("articlesById", () => {
  it("keeps the earliest ingested item of a repeated id, as the engine does, whatever the input order", () => {
    const early = item(5, "2026-12-07T10:00:00Z", "first read");
    const late = item(5, "2026-12-07T12:00:00Z", "read again");
    expect(articlesById([late, early]).get("5")?.title).toBe("first read");
    expect(articlesById([early, late]).get("5")?.title).toBe("first read");
  });
});
