import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NewsItem } from "@/lib/angler/news/news";
import { parseConfig } from "@/lib/config/config";
import { reportEnv } from "@/tests/support/report-env";
import { pollNews } from "./arm-news";

const getNews = vi.hoisted(() => vi.fn());
vi.mock("@/lib/angler/news/news", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/angler/news/news")>()),
  getNews,
}));
vi.mock("../../ingest/read-market", () => ({
  readTokenCoin: async () => ({
    pool: {},
    poolNotice: undefined,
    token: { address: "TokenA", symbol: "JUP", coinId: "jupiter-exchange-solana" },
    coin: { id: "jupiter-exchange-solana", name: "Jupiter" },
  }),
}));
vi.mock("@/lib/coingecko/client", () => ({ coingeckoGet: async () => ({}) }));

const config = parseConfig({ ...reportEnv, ANGLER_API_KEY: "fakefakefake" });
const now = new Date("2026-12-08T12:00:00.000Z");
const query = { token: "TokenA", side: "buy" as const, minImportance: 70, keyword: "" };

function article(id: number, ingestedAt: string, overrides: Partial<NewsItem> = {}): NewsItem {
  return {
    id,
    sourceId: undefined,
    title: `Jupiter headline ${id}`,
    url: undefined,
    importanceScore: 80,
    coins: ["JUP"],
    coinEntities: [{ name: "Jupiter", symbol: "JUP", canonicalId: "JUP", confidence: 1 }],
    equityEntities: [],
    summary: undefined,
    publishedAt: "2026-12-08T11:00:00.000Z",
    ingestedAt,
    late: false,
    ...overrides,
  };
}

beforeEach(() => getNews.mockReset());

describe("pollNews", () => {
  it("sets the cursor on the first poll and reads no news, so arming never fires on an old item", async () => {
    const answer = await pollNews(query, config, now);
    expect(answer).toMatchObject({
      provenance: null,
      cursor: now.toISOString(),
      truncated: false,
      items: [],
    });
    expect(getNews).not.toHaveBeenCalled();
  });

  it("reads back over the lookback and matches an item ingested before the cursor but after arming", async () => {
    const since = "2026-12-08T11:59:45.000Z";
    const after = "2026-12-08T11:58:00.000Z";
    getNews.mockResolvedValue({
      nextCursor: null,
      items: [
        article(1, "2026-12-08T11:57:00.000Z"),
        article(2, "2026-12-08T11:59:00.000Z"),
        article(3, "2026-12-08T11:59:30.000Z", { importanceScore: 20 }),
        article(4, "2026-12-08T11:59:40.000Z", { late: true }),
        article(5, "2026-12-08T11:59:50.000Z", {
          coinEntities: [{ name: "Jupiter Wallet", symbol: "JUP", canonicalId: "JUP", confidence: 1 }],
          equityEntities: [],
        }),
      ],
    });
    const answer = await pollNews({ ...query, since, after }, config, now);
    expect(getNews.mock.calls[0]?.[0]).toMatchObject({
      coin: "JUP",
      from: new Date("2026-12-08T11:29:45.000Z"),
      to: now,
    });
    expect(answer.items.map((found) => found.id)).toEqual([2]);
    expect(answer.cursor).toBe(since);
  });

  it("matches only the items whose headline holds the rule's keyword", async () => {
    getNews.mockResolvedValue({
      nextCursor: null,
      items: [
        article(1, "2026-12-08T11:59:00.000Z", { title: "Jupiter lists a new market" }),
        article(2, "2026-12-08T11:59:10.000Z", { title: "Jupiter team unlocks tokens" }),
      ],
    });
    const answer = await pollNews({ ...query, keyword: "LISTS", since: "2026-12-08T11:58:00.000Z" }, config, now);
    expect(answer.items.map((found) => found.id)).toEqual([1]);
    expect(answer.recent.map((found) => found.id)).toEqual([1]);
  });

  it("holds a cursor from long ago to the lookback, so a caller cannot widen the read or match old news", async () => {
    getNews.mockResolvedValue({ nextCursor: null, items: [article(1, "2026-12-08T11:00:00.000Z")] });
    const answer = await pollNews({ ...query, since: "2020-01-01T00:00:00.000Z" }, config, now);
    expect(getNews.mock.calls[0]?.[0]).toMatchObject({ from: new Date("2026-12-08T11:00:00.000Z") });
    expect(answer.items).toEqual([]);
  });
});
