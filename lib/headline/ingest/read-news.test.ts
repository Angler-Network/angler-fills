import { describe, expect, it, vi } from "vitest";
import { AnglerError } from "@/lib/angler/errors";
import type { NewsArgs, NewsCoin, NewsEquity, NewsItem, NewsPage } from "@/lib/angler/news/news";
import { parseConfig } from "@/lib/config/config";
import { reportEnv, REPORT_SOL } from "@/tests/support/report-env";
import { sampleAddress } from "@/tests/support/solana-samples";
import { readHeadlineNews } from "./read-news";
import { headlineWindow } from "./window";

const config = parseConfig(reportEnv);
const window = headlineWindow(new Date("2026-12-08T12:00:00Z"));
const TOKEN = { address: sampleAddress(1), symbol: "JUP", coinId: "jupiter-exchange-solana" };

function item(id: number, coin: NewsCoin): NewsItem {
  return {
    id,
    sourceId: undefined,
    title: `A headline about ${coin.name}`,
    url: undefined,
    importanceScore: 80,
    coins: [coin.symbol],
    coinEntities: [coin],
    equityEntities: [],
    summary: undefined,
    publishedAt: "2026-12-08T10:00:00Z",
    ingestedAt: "2026-12-08T10:00:05Z",
    late: false,
  };
}

const entity = (name: string, symbol: string): NewsCoin => ({ name, symbol, canonicalId: symbol, confidence: 1 });

const pageOf = (items: NewsItem[]) =>
  vi.fn(async (_args: NewsArgs): Promise<NewsPage> => ({ items, nextCursor: null }));
const failing = (error: AnglerError) =>
  vi.fn(async (): Promise<NewsPage> => {
    throw error;
  });

describe("readHeadlineNews", () => {
  it("matches a token on its symbol and the name of its listed coin", async () => {
    const load = pageOf([item(1, entity("Jupiter", "JUP")), item(2, entity("Other", "JUP"))]);
    const news = await readHeadlineNews(TOKEN, { id: TOKEN.coinId, name: "Jupiter" }, window, config, load);
    expect(news.items.map((entry) => entry.id)).toEqual([1]);
    expect(news.fetched).toBe(2);
  });

  it("matches the native mint on its symbol alone, with no coin to read", async () => {
    const load = pageOf([item(1, entity("Solana", "SOL"))]);
    const native = { address: REPORT_SOL, symbol: "SOL", coinId: "wrapped-solana" };
    expect((await readHeadlineNews(native, null, window, config, load)).items).toHaveLength(1);
  });

  it("says which of the two causes it was when a token has no coin to match on", async () => {
    const load = pageOf([]);
    const unlinked = await readHeadlineNews({ ...TOKEN, coinId: undefined }, null, window, config, load);
    expect(unlinked.unavailable).toMatch(/links this token to no listed coin/);
    const unknown = await readHeadlineNews(TOKEN, null, window, config, load);
    expect(unknown.unavailable).toContain("jupiter-exchange-solana");
    expect(load).not.toHaveBeenCalled();
  });

  it("names the cause the client reports, not a guess", async () => {
    const coin = { id: TOKEN.coinId, name: "Jupiter" };
    const noKey = failing(new AnglerError("config", "/v1/news", "ANGLER_API_KEY is not set"));
    expect((await readHeadlineNews(TOKEN, coin, window, config, noKey)).unavailable).toContain(
      "ANGLER_API_KEY is not set",
    );
    const broken = failing(new AnglerError("fixture", "/v1/news", "fixture abc.json is not JSON"));
    expect((await readHeadlineNews(TOKEN, coin, window, config, broken)).unavailable).toContain("abc.json is not JSON");
  });

  it("does not hide an upstream failure as an empty state", async () => {
    const down = failing(new AnglerError("http", "/v1/news", "Bad Gateway", 502));
    const outcome = await readHeadlineNews(TOKEN, { id: TOKEN.coinId, name: "Jupiter" }, window, config, down).catch(
      (error: unknown) => error,
    );
    expect(outcome).toBeInstanceOf(AnglerError);
  });

  describe("a tokenized stock", () => {
    const STOCK = {
      address: sampleAddress(2),
      symbol: "NVDAx",
      coinId: "nvidia-xstock",
      stock: { mint: sampleAddress(2), ticker: "NVDA", company: "Nvidia" },
    };
    const tag = (symbol: string, confidence = 0.95): NewsEquity => ({
      name: "NVIDIA",
      symbol,
      canonicalId: symbol,
      confidence,
    });
    const tagged = (id: number, ...equityEntities: NewsEquity[]): NewsItem => ({
      ...item(id, entity("Bitcoin", "BTC")),
      title: "Nvidia unveils a new chip",
      coinEntities: [],
      equityEntities,
    });
    const elsewhere: NewsItem = { ...tagged(5, tag("NVDA")), title: "Nebius Stock Slides 7%" };

    it("asks Angler for the company's name, not a coin, and keeps the items tagged with its ticker that name it, with no coin read", async () => {
      const items = [tagged(1, tag("NVDA")), tagged(2, tag("AMD")), tagged(3, tag("NVDA", 0.5)), tagged(4), elsewhere];
      const load = pageOf(items);
      const news = await readHeadlineNews(STOCK, null, window, config, load);
      expect(load.mock.calls[0]?.[0]).toMatchObject({ text: "Nvidia" });
      expect(load.mock.calls[0]?.[0]).not.toHaveProperty("coin", expect.anything());
      expect(news.items.map((entry) => entry.id)).toEqual([1]);
      expect({ fetched: news.fetched, named: news.named, unavailable: news.unavailable }).toEqual({
        fetched: 5,
        named: 2,
        unavailable: null,
      });
    });

    it("says so when the company has headlines and not one equity tag, as a plan that hides equities gives", async () => {
      const news = await readHeadlineNews(STOCK, null, window, config, pageOf([tagged(1), tagged(2)]));
      expect(news.unavailable).toContain("2 headlines that mention Nvidia");
      expect(news.unavailable).toContain("hide equity entities");
      expect(news.items).toEqual([]);
    });

    it("finds no news, without a reason, when Angler has none about the company", async () => {
      const news = await readHeadlineNews(STOCK, null, window, config, pageOf([]));
      expect({ items: news.items, unavailable: news.unavailable }).toEqual({ items: [], unavailable: null });
    });
  });
});
