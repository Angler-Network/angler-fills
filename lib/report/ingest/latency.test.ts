import { afterEach, describe, expect, it, vi } from "vitest";
import { parseConfig } from "@/lib/config";
import { REPORT_USDC, reportEnv } from "@/lib/test/report-env";
import { sampleAddress } from "@/lib/test/solana-samples";
import { computeSwapCost } from "../swap-cost";
import { minuteStart } from "../market-price";
import { candle, marketData, PARAMS, swap } from "../test-helpers";
import type { Swap } from "../types";
import { buildLatency } from "./latency";
import { latencySchema } from "./latency-schema";
import { ohlcvBody, poolBody } from "./test-fixtures";
import type { ReadCache } from "./request-cache";

const config = parseConfig({ ...reportEnv, COINGECKO_API_KEY: "fakefakefakefake", ANGLER_API_KEY: "fakefakefake" });
const WINDOW = { from: "2026-11-09T12:00", to: "2026-12-08T12:00" };
const SWAP_TIMESTAMP = Date.UTC(2026, 11, 8, 11, 0, 30) / 1000;
const POOL = sampleAddress(10);
const LISTED = sampleAddress(2);
const LOOK_ALIKE = sampleAddress(3);
const POOL_2 = sampleAddress(11);
const SYMBOL = LISTED.slice(0, 4);

/** Prices the swap the way the report does: the close of the minute before it is the market price. */
function rowFor(overrides: Partial<Swap> & { timestamp: number }, soldPrice = "1", boughtPrice = "199.5") {
  const before = (close: string) => [candle(minuteStart(overrides.timestamp) - 60, close, close)];
  const market = marketData({
    soldCandles: before(soldPrice),
    boughtCandles: before(boughtPrice),
    solCandles: before("150"),
  });
  return computeSwapCost(swap(overrides), market, PARAMS);
}
const buy = (token: string, pool: string, timestamp: number) =>
  rowFor({ poolAddress: pool, timestamp, bought: { address: token, amount: "0.5" } });
const sellOf = (token: string, pool: string, timestamp: number) =>
  rowFor(
    {
      poolAddress: pool,
      timestamp,
      sold: { address: token, amount: "0.5" },
      bought: { address: REPORT_USDC, amount: "96" },
    },
    "199.5",
    "1",
  );

const article = {
  id: 7,
  title: "AAA lists on a big exchange",
  url: "https://news.example.test/7",
  importance_score: 80,
  coins: [SYMBOL],
  entities: [{ type: "coin", name: SYMBOL, symbol: SYMBOL, confidence: 0.9 }],
  published_at: "2026-12-08T09:59:55Z",
  ingested_at: "2026-12-08T10:00:30Z",
  late: false,
};

type Stub = { publicationPrice: number | null; news: () => Response; candles?: () => Response };
const okNews = () => new Response(JSON.stringify({ items: [article] }));

function stubNetwork(stub: Stub) {
  const fetchMock = vi.fn(async (input: string | URL | Request) => {
    const url = new URL(String(input));
    if (url.origin === new URL(reportEnv.ANGLER_API_BASE_URL).origin) return stub.news();
    const [before, limit] = [Number(url.searchParams.get("before_timestamp")), Number(url.searchParams.get("limit"))];
    if (url.pathname.includes("/ohlcv/") && stub.candles !== undefined) return stub.candles();
    if (url.pathname.includes("/ohlcv/"))
      return new Response(JSON.stringify(ohlcvBody(stub.publicationPrice, before, limit)));
    const pool = url.pathname.endsWith(POOL) ? [LISTED, POOL] : [LOOK_ALIKE, POOL_2];
    return new Response(
      JSON.stringify(poolBody(pool[1] as string, pool[0] as string, REPORT_USDC, "1000000", { [LISTED]: "token-a" })),
    );
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const urlsOf = (fetchMock: ReturnType<typeof stubNetwork>) => fetchMock.mock.calls.map(([url]) => new URL(String(url)));
const cache = (): ReadCache => new Map();

afterEach(() => vi.unstubAllGlobals());

describe("buildLatency", () => {
  it("joins the news before a swap to the price at publication and reads each symbol once", async () => {
    const fetchMock = stubNetwork({ publicationPrice: 190, news: okNews });
    const rows = [
      buy(LISTED, POOL, SWAP_TIMESTAMP),
      sellOf(LISTED, POOL, SWAP_TIMESTAMP + 3600),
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
      delaySeconds: "3600",
      publication: { price: "190", candleTimestamp: Date.UTC(2026, 11, 8, 10, 0, 0) / 1000 },
      fillPriceUsd: "200",
      delayCostUsd: "5",
    });
    expect(latency.swaps[1]).toMatchObject({ token: { side: "sell" }, delayCostUsd: "-1", delaySeconds: "7200" });
    expect(latency.totals).toMatchObject({
      swapsWithNews: 2,
      swapsWithoutNews: 1,
      swapsWithoutListedCoin: 1,
      totalDelayCostUsd: "4",
    });
    expect(latency.totals.medianDelaySeconds).toBe("5400");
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
      swaps: [{ status: "no_publication_price", delaySeconds: "3600", news: { id: 7 } }],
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
    const stale = { ...article, published_at: "2026-12-05T10:59:55Z", ingested_at: "2026-12-05T11:00:30Z" };
    const fetchMock = stubNetwork({
      publicationPrice: 190,
      news: () => new Response(JSON.stringify({ items: [stale] })),
    });
    const latency = await buildLatency([buy(LISTED, POOL, SWAP_TIMESTAMP)], config, cache(), WINDOW);
    expect(latency).toMatchObject({
      status: "ready",
      swaps: [{ status: "no_recent_news", delaySeconds: String(3 * 86_400), news: { id: 7 } }],
      totals: { swapsWithNews: 0, swapsWithoutRecentNews: 1, medianDelaySeconds: null },
    });
    expect(urlsOf(fetchMock).some((url) => url.pathname.includes("/ohlcv/"))).toBe(false);
  });
});
