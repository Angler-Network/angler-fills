import { describe, expect, it } from "vitest";
import { AnglerError } from "./errors";
import { NEWS_MAX_LIMIT, newsPageSchema, newsPageWireSchema, newsRequest } from "./news";

// Shapes below are what GET /v1/news answered on 8 December 2026 for ?coin=SOL, with the article text shortened.
const item = {
  id: 912345,
  source_id: 7,
  external_id: "0xabc",
  url: "https://example.test/post",
  title: "SEC approves spot SOL ETF",
  content: "Full article text that the app never reads.",
  lang: "en",
  importance_score: 92,
  coins: ["SOL", "BTC"],
  summary_short: "The SEC approved a spot SOL ETF.",
  published_at: "2026-12-05T10:15:00Z",
  ingested_at: "2026-12-05T10:15:07.5Z",
  is_unique: true,
  entities: [
    { type: "coin", name: "Solana", symbol: "SOL", canonical_id: "SOL", role: "primary", confidence: 0.95 },
    { type: "country", name: "United States", confidence: 0.9 },
  ],
  late: false,
};

describe("newsPageSchema", () => {
  it("reads an item and ignores the fields the app does not use", () => {
    const page = newsPageSchema.parse({ items: [item], next_cursor: "abc" });
    expect(page).toEqual({
      nextCursor: "abc",
      items: [
        {
          id: 912345,
          sourceId: 7,
          title: "SEC approves spot SOL ETF",
          url: "https://example.test/post",
          importanceScore: 92,
          coins: ["SOL", "BTC"],
          coinEntities: [{ name: "Solana", symbol: "SOL", canonicalId: "SOL", confidence: 0.95 }],
          summary: "The SEC approved a spot SOL ETF.",
          publishedAt: "2026-12-05T10:15:00Z",
          ingestedAt: "2026-12-05T10:15:07.5Z",
          late: false,
        },
      ],
    });
  });

  it("accepts the last page: no next_cursor, no coins, no summary, no link", () => {
    const { coins, summary_short, url, ...bare } = item;
    expect([coins, summary_short, url]).toHaveLength(3);
    const page = newsPageSchema.parse({ items: [bare] });
    expect(page.nextCursor).toBeNull();
    expect(page.items[0]).toMatchObject({ coins: [], summary: undefined, url: undefined });
  });

  it("accepts an empty page, which is what a plan without coin entities gets", () => {
    expect(newsPageSchema.parse({ items: [] })).toEqual({ items: [], nextCursor: null });
  });

  it("reads items: null, which Angler answers for a coin it does not know, as an empty page", () => {
    expect(newsPageSchema.parse({ items: null })).toEqual({ items: [], nextCursor: null });
  });

  it("keeps an item whose link is not http(s), without the link", () => {
    const page = newsPageSchema.parse({ items: [{ ...item, url: "javascript:alert(1)" }] });
    expect(page.items[0]?.url).toBeUndefined();
    expect(page.items[0]?.title).toBe(item.title);
  });

  it.each([
    ["importance above 100", { importance_score: 101 }],
    ["a published time without a zone", { published_at: "2026-12-05T10:15:00" }],
    ["an ingested time that is not a time", { ingested_at: "yesterday" }],
    ["a missing late flag", { late: undefined }],
    ["a text id", { id: "912345" }],
  ])("rejects an item with %s", (_name, change) => {
    expect(newsPageSchema.safeParse({ items: [{ ...item, ...change }] }).success).toBe(false);
  });

  it("rejects a body that is not a page", () => {
    expect(newsPageSchema.safeParse({ error: "plan_required" }).success).toBe(false);
  });
});

describe("newsPageWireSchema", () => {
  it("drops the article text, so a recorded fixture holds none", () => {
    const stored = newsPageWireSchema.parse({ items: [item] });
    expect(JSON.stringify(stored)).not.toContain("Full article text");
    expect(stored.items[0]).not.toHaveProperty("content");
    expect(JSON.stringify(stored)).not.toContain("United States");
    expect(stored.items[0]?.entities).toEqual([
      { type: "coin", name: "Solana", symbol: "SOL", canonical_id: "SOL", confidence: 0.95 },
    ]);
    expect(newsPageSchema.parse(stored).items[0]?.title).toBe(item.title);
  });
});

describe("newsRequest", () => {
  const from = new Date("2026-11-09T11:25:21.172Z");
  const to = new Date("2026-12-08T11:25:21.172Z");

  it("sends the coin, the window and the largest page", () => {
    expect(newsRequest({ coin: " SOL ", from, to })).toEqual({
      path: "/v1/news",
      query: { coin: "SOL", from: "2026-11-09T11:25:21.172Z", to: "2026-12-08T11:25:21.172Z", limit: NEWS_MAX_LIMIT },
    });
  });

  it("writes the symbol in uppercase, the case the API documents, so any case gives one request", () => {
    const upper = newsRequest({ coin: "BONK", from, to });
    expect(newsRequest({ coin: " bonk ", from, to })).toEqual(upper);
    expect(newsRequest({ coin: "Bonk", from, to })).toEqual(upper);
  });

  it("adds the cursor of the previous page", () => {
    expect(newsRequest({ coin: "SOL", from, to, cursor: "abc" }).query).toMatchObject({ cursor: "abc" });
    expect(newsRequest({ coin: "SOL", from, to }).query).not.toHaveProperty("cursor", expect.anything());
  });

  it("keeps the same request for the same window, whoever builds it", () => {
    expect(newsRequest({ coin: "SOL", from: new Date(from), to: new Date(to) })).toEqual(
      newsRequest({ coin: "SOL", from, to }),
    );
  });

  it.each([
    ["an empty coin", { coin: "  " }],
    ["a limit of 0", { limit: 0 }],
    ["a limit above the maximum", { limit: NEWS_MAX_LIMIT + 1 }],
    ["a fractional limit", { limit: 1.5 }],
    ["an invalid date", { from: new Date("nope") }],
  ])("refuses %s", (_name, change) => {
    expect(() => newsRequest({ coin: "SOL", from, to, ...change })).toThrowError(AnglerError);
  });
});
