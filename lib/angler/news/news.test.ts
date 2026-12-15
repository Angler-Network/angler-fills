import { describe, expect, it } from "vitest";
import { AnglerError } from "../errors";
import { NEWS_MAX_LIMIT, newsPageSchema, newsPageWireSchema, newsRequest, normalizeSymbol } from "./news";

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
          equityEntities: [],
          summary: "The SEC approved a spot SOL ETF.",
          publishedAt: "2026-12-05T10:15:00Z",
          ingestedAt: "2026-12-05T10:15:07.5Z",
          late: false,
        },
      ],
    });
  });

  it("keeps an equity entity of a listed company beside the coin entities", () => {
    const entities = [
      ...item.entities,
      { type: "equity", name: "NVIDIA", symbol: "NVDA", canonical_id: "NVDA", confidence: 0.97 },
    ];
    const [read] = newsPageSchema.parse({ items: [{ ...item, entities }] }).items;
    expect(read?.equityEntities).toEqual([{ name: "NVIDIA", symbol: "NVDA", canonicalId: "NVDA", confidence: 0.97 }]);
    expect(read?.coinEntities).toHaveLength(1);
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

  it.each([
    ["$WIF", "WIF"],
    [" $wif ", "WIF"],
    ["$$WIF", "WIF"],
    ["BONK", "BONK"],
    ["bonk", "BONK"],
    ["W$F", "W$F"],
  ])("asks for the coin %j as %j, without the leading $ Coingecko writes for some tokens", (symbol, sent) => {
    expect(normalizeSymbol(symbol)).toBe(sent);
    expect(newsRequest({ coin: symbol, from, to }).query?.coin).toBe(sent);
  });

  it("asks for a minimum importance only when the caller gives one, and refuses a number that is not 0 to 100", () => {
    expect(newsRequest({ coin: "JUP", from, to, minImportance: 30 }).query).toMatchObject({ min_importance: 30 });
    expect(newsRequest({ coin: "JUP", from, to }).query).not.toHaveProperty("min_importance", expect.anything());
    for (const minImportance of [-1, 101, 30.5]) {
      expect(() => newsRequest({ coin: "JUP", from, to, minImportance })).toThrowError(AnglerError);
    }
  });

  it("searches a company by its name as q, with no coin, for the news of a tokenized stock", () => {
    const { query } = newsRequest({ text: " Nvidia ", from, to, minImportance: 30 });
    expect(query).toMatchObject({ q: "Nvidia", min_importance: 30, limit: NEWS_MAX_LIMIT });
    expect(query).not.toHaveProperty("coin", expect.anything());
  });

  it.each([
    ["neither a coin nor a text", {}],
    ["both a coin and a text", { coin: "NVDA", text: "Nvidia" }],
    ["a text under 3 characters, which Angler answers 400", { text: "AI" }],
  ])("refuses %s", (_name, args) => {
    expect(() => newsRequest({ from, to, ...args })).toThrowError(AnglerError);
  });

  it("adds the cursor of the previous page", () => {
    expect(newsRequest({ coin: "SOL", from, to, cursor: "abc" }).query).toMatchObject({ cursor: "abc" });
    expect(newsRequest({ coin: "SOL", from, to }).query).not.toHaveProperty("cursor", expect.anything());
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

describe("the title of an item", () => {
  const ZH = "DeFi及AI代币普涨，RAY近24小时涨超21%";
  const EN = "DeFi and AI tokens rally, RAY up over 21% in 24 hours";
  const SUMMARY = "DeFi and AI tokens rose; RAY gained more than 21% in a day.";
  const titleOf = (fields: object) => {
    const [first] = newsPageSchema.parse({ items: [{ ...item, ...fields }], next_cursor: null }).items;
    if (first === undefined) throw new Error("the page has no item");
    return first;
  };

  it.each([
    ["an English item", { title: item.title }, { title: item.title }],
    [
      "a Chinese item with a translation: the translation, tagged with the language",
      { title: ZH, lang: "zh", translations: { en: { title: EN } }, summary_short: SUMMARY },
      { title: EN, originalTitle: ZH, language: "zh" },
    ],
    [
      "a Chinese item with no translation: its English summary",
      { title: ZH, lang: "zh", summary_short: SUMMARY },
      { title: SUMMARY, originalTitle: ZH, language: "zh" },
    ],
    [
      "a Chinese item with neither: the title as written",
      { title: ZH, lang: "zh", summary_short: undefined },
      { title: ZH, language: "zh" },
    ],
    [
      "a recording with no lang and a Chinese title: taken as not English",
      { title: ZH, lang: undefined, summary_short: SUMMARY },
      { title: SUMMARY, originalTitle: ZH },
    ],
    [
      "a recording with no lang and an English title that has a few foreign letters",
      { title: "Ledger 推出 new wallet for Solana users", lang: undefined, summary_short: SUMMARY },
      { title: "Ledger 推出 new wallet for Solana users" },
    ],
  ])("%s", (_name, fields, expected) => {
    expect(titleOf(fields)).toMatchObject(expected);
    if (!("originalTitle" in expected)) expect(titleOf(fields).originalTitle).toBeUndefined();
  });

  it("does not keep the translated text of the article, only its English title", () => {
    const stored = newsPageWireSchema.parse({
      items: [{ ...item, lang: "zh", translations: { en: { title: EN, content: "Full translated text" } } }],
    });
    expect(JSON.stringify(stored)).not.toContain("Full translated text");
    expect(stored.items[0]?.translations?.en?.title).toBe(EN);
  });
});
