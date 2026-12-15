import { afterEach, describe, expect, it, vi } from "vitest";
import { SiteLimitError, resetSiteLimit } from "@/lib/coingecko/site-limit";
import { parseConfig } from "@/lib/config/config";
import { reportEnv } from "@/tests/support/report-env";
import { buildLatency } from "./latency";
import { latencySchema } from "../../schema/latency-schema";
import {
  article,
  buy,
  cache,
  config,
  LISTED,
  LOOK_ALIKE,
  okNews,
  POOL,
  POOL_2,
  sellOf,
  stubNetwork,
  SWAP_TIMESTAMP,
  SYMBOL,
  urlsOf,
  WINDOW,
} from "@/tests/support/latency-stub";

afterEach(() => vi.unstubAllGlobals());

describe("buildLatency", () => {
  it("joins the news before a swap to the price at publication and reads each symbol once", async () => {
    const fetchMock = stubNetwork({ publicationPrice: 190, news: okNews });
    const rows = [
      buy(LISTED, POOL, SWAP_TIMESTAMP),
      sellOf(LISTED, POOL, SWAP_TIMESTAMP + 600),
      buy(LISTED, POOL, SWAP_TIMESTAMP - 2 * 86_400),
      buy(LOOK_ALIKE, POOL_2, SWAP_TIMESTAMP),
    ];
    const latency = latencySchema.parse(await buildLatency(rows, config, cache(), WINDOW));

    expect(latency.status).toBe("ready");
    if (latency.status !== "ready") return;
    expect(latency.swaps.map((entry) => entry.status)).toEqual(["matched", "matched", "no_news", "no_listed_coin"]);
    // Bought 0.5 for $100 (fill $200) against $190 at publication: the delay cost the buyer $5. The sale of 0.5 for $96 (fill $192): the seller gained $1.
    expect(latency.swaps[0]).toMatchObject({
      news: { id: 7, title: article.title, ingestedAt: article.ingested_at },
      delaySeconds: "900",
      publication: { price: "190", candleTimestamp: Date.UTC(2026, 11, 8, 10, 45, 0) / 1000 },
      fillPriceUsd: "200",
      delayCostUsd: "5",
    });
    expect(latency.swaps[1]).toMatchObject({ token: { side: "sell" }, delayCostUsd: "-1", delaySeconds: "1500" });
    expect(latency.totals).toMatchObject({
      swapsWithNews: 2,
      swapsWithoutNews: 1,
      swapsWithoutListedCoin: 1,
      totalDelayCostUsd: "4",
    });
    expect(latency.totals.medianDelaySeconds).toBe("1200");
    expect(latency.news.coins).toEqual([
      { symbol: SYMBOL.toUpperCase(), coveredFrom: "2026-11-09T12:00:00.000Z", truncated: false },
    ]);

    const urls = urlsOf(fetchMock);
    expect(urls.filter((url) => url.pathname.endsWith("/v1/news"))).toHaveLength(1);
    const candles = urls.filter((url) => url.pathname.includes("/ohlcv/"));
    expect(candles.every((url) => url.searchParams.get("token") === LISTED)).toBe(true);
    expect(new Set(candles.map((url) => url.href)).size).toBe(candles.length);
  });

  it("keeps the article and the delay when no candle opens at publication", async () => {
    stubNetwork({ publicationPrice: null, news: okNews });
    const latency = await buildLatency([buy(LISTED, POOL, SWAP_TIMESTAMP)], config, cache(), WINDOW);
    expect(latency).toMatchObject({
      status: "ready",
      swaps: [{ status: "no_publication_price", delaySeconds: "900", news: { id: 7 } }],
      totals: { swapsWithNews: 1, swapsWithDelayCost: 0, totalDelayCostUsd: "0" },
    });
  });

  it("reads no news when no swap has a listed coin", async () => {
    const fetchMock = stubNetwork({ publicationPrice: 190, news: okNews });
    const latency = await buildLatency([buy(LOOK_ALIKE, POOL_2, SWAP_TIMESTAMP)], config, cache(), WINDOW);
    expect(latency).toMatchObject({ status: "ready", swaps: [{ status: "no_listed_coin" }] });
    expect(urlsOf(fetchMock).some((url) => url.pathname.endsWith("/v1/news"))).toBe(false);
  });

  it("leaves the section unavailable, and does not fail the report, when Angler fails", async () => {
    stubNetwork({ publicationPrice: 190, news: () => new Response("{}", { status: 500 }) });
    await expect(buildLatency([buy(LISTED, POOL, SWAP_TIMESTAMP)], config, cache(), WINDOW)).resolves.toEqual({
      status: "unavailable",
      reason: "news_failed",
    });
  });

  it("says so when there is no Angler key outside demo mode", async () => {
    stubNetwork({ publicationPrice: 190, news: okNews });
    const keyless = parseConfig({ ...reportEnv, COINGECKO_API_KEY: "fakefakefakefake" });
    await expect(buildLatency([buy(LISTED, POOL, SWAP_TIMESTAMP)], keyless, cache(), WINDOW)).resolves.toEqual({
      status: "unavailable",
      reason: "no_angler_key",
    });
  });

  it("turns a failed candle read into the row's own outcome, and the section and the other rows still build", async () => {
    stubNetwork({ publicationPrice: 190, news: okNews, candles: () => new Response("{}", { status: 429 }) });
    const rows = [buy(LISTED, POOL, SWAP_TIMESTAMP), buy(LISTED, POOL, SWAP_TIMESTAMP - 2 * 86_400)];
    const latency = await buildLatency(rows, config, cache(), WINDOW);
    expect(latency).toMatchObject({
      status: "ready",
      swaps: [{ status: "no_publication_price", reason: "read_failed", news: { id: 7 } }, { status: "no_news" }],
      totals: { swapsWithNews: 1, swapsWithDelayCost: 0 },
    });
  });

  it("reads no candle for an article older than the lookback, and lists it with its age", async () => {
    const stale = { ...article, published_at: "2026-12-08T09:59:55Z", ingested_at: "2026-12-08T10:00:30Z" };
    const fetchMock = stubNetwork({
      publicationPrice: 190,
      news: () => new Response(JSON.stringify({ items: [stale] })),
    });
    const latency = await buildLatency([buy(LISTED, POOL, SWAP_TIMESTAMP)], config, cache(), WINDOW);
    expect(latency).toMatchObject({
      status: "ready",
      swaps: [{ status: "no_recent_news", delaySeconds: "3600", news: { id: 7 } }],
      totals: { swapsWithNews: 0, swapsWithoutRecentNews: 1, medianDelaySeconds: null },
    });
    expect(urlsOf(fetchMock).some((url) => url.pathname.includes("/ohlcv/"))).toBe(false);
  });
});

describe("buildLatency when the site-wide Coingecko limit is used up", () => {
  it("fails the build, so no report with rows missing is answered or kept", async () => {
    stubNetwork({ publicationPrice: 190, news: okNews });
    resetSiteLimit();
    // The pool read of the swap takes the one call; the candle read at publication is refused.
    const limited = parseConfig({
      ...reportEnv,
      COINGECKO_CACHE_SECONDS: "0",
      COINGECKO_API_KEY: "fakefakefakefake",
      ANGLER_API_KEY: "fakefakefake",
      COINGECKO_MAX_CALLS_PER_MINUTE: "1",
    });
    await expect(buildLatency([buy(LISTED, POOL, SWAP_TIMESTAMP)], limited, cache(), WINDOW)).rejects.toBeInstanceOf(
      SiteLimitError,
    );
    resetSiteLimit();
  });
});
