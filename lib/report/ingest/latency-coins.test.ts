import { afterEach, describe, expect, it, vi } from "vitest";
import { parseConfig } from "@/lib/config";
import { reportEnv } from "@/lib/test/report-env";
import { buildLatency } from "./latency";
import { latencySchema } from "./latency-schema";
import {
  buy,
  cache,
  LISTED,
  LISTED_B,
  LISTED_C,
  okNews,
  POOL,
  POOL_B,
  POOL_C,
  stubNetwork,
  SWAP_TIMESTAMP,
  SYMBOL_B,
  SYMBOL_C,
  urlsOf,
  WINDOW,
} from "./latency-test-stub";

afterEach(() => vi.unstubAllGlobals());

describe("a wallet with several coins", () => {
  const rows = () => [
    buy(LISTED, POOL, SWAP_TIMESTAMP),
    buy(LISTED_B, POOL_B, SWAP_TIMESTAMP),
    buy(LISTED_C, POOL_C, SWAP_TIMESTAMP),
  ];
  const configWith = (env: Record<string, string>) =>
    parseConfig({ ...reportEnv, COINGECKO_API_KEY: "fakefakefakefake", ANGLER_API_KEY: "fakefakefake", ...env });
  const failing = (symbol: string, status: number) => (coin: string) =>
    coin === symbol.toUpperCase() ? new Response("{}", { status }) : okNews(coin);

  type Case = {
    name: string;
    env: Record<string, string>;
    news: (coin: string) => Response;
    unread: { symbol: string; reason: string }[];
    statuses: string[];
    newsCalls: number;
  };

  it.each<Case>([
    {
      name: "one coin whose read fails",
      env: {},
      news: failing(SYMBOL_B, 500),
      unread: [{ symbol: SYMBOL_B.toUpperCase(), reason: "failed" }],
      statuses: ["matched", "news_not_read", "matched"],
      newsCalls: 3,
    },
    {
      name: "coins the call budget no longer holds",
      // The first coin reserves its 3 pages, so the two that start with it find nothing left.
      env: { LATENCY_NEWS_MAX_CALLS: "3" },
      news: okNews,
      unread: [
        { symbol: SYMBOL_B.toUpperCase(), reason: "over_budget" },
        { symbol: SYMBOL_C.toUpperCase(), reason: "over_budget" },
      ],
      statuses: ["matched", "news_not_read", "news_not_read"],
      newsCalls: 1,
    },
    {
      name: "a rate limit, after which no new coin starts",
      env: { LATENCY_NEWS_CONCURRENCY: "1" },
      news: failing(SYMBOL_B, 429),
      unread: [
        { symbol: SYMBOL_B.toUpperCase(), reason: "rate_limited" },
        { symbol: SYMBOL_C.toUpperCase(), reason: "rate_limited" },
      ],
      statuses: ["matched", "news_not_read", "news_not_read"],
      newsCalls: 2,
    },
  ])("keeps the coins it read and lists the rest with the reason: $name", async (row) => {
    const fetchMock = stubNetwork({ publicationPrice: 190, news: row.news });
    const latency = latencySchema.parse(await buildLatency(rows(), configWith(row.env), cache(), WINDOW));

    expect(latency.status).toBe("ready");
    if (latency.status !== "ready") return;
    expect(latency.swaps.map((entry) => entry.status)).toEqual(row.statuses);
    expect(latency.news.unreadCoins).toEqual(row.unread);
    const read = latency.news.coins.map((coin) => coin.symbol);
    expect(read).toEqual(expect.not.arrayContaining(row.unread.map((coin) => coin.symbol)));
    expect(latency.totals).toMatchObject({
      swapsNewsNotRead: row.unread.length,
      swapsWithoutNews: 0,
      swapsWithNews: rows().length - row.unread.length,
    });
    expect(urlsOf(fetchMock).filter((url) => url.pathname.endsWith("/v1/news"))).toHaveLength(row.newsCalls);
  });

  it("is unavailable only when every coin fails", async () => {
    stubNetwork({ publicationPrice: 190, news: () => new Response("{}", { status: 500 }) });
    await expect(buildLatency(rows(), configWith({}), cache(), WINDOW)).resolves.toEqual({
      status: "unavailable",
      reason: "news_failed",
    });
  });
});
