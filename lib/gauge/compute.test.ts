import { describe, expect, it, vi } from "vitest";
import { AnglerError } from "@/lib/angler/errors";
import type { NewsItem } from "@/lib/angler/news";
import { CoingeckoError } from "@/lib/coingecko/errors";
import type { Ohlcv } from "@/lib/coingecko/ohlcv";
import type { PoolToken } from "@/lib/coingecko/pool";
import { type AppConfig, parseConfig } from "@/lib/config";
import { reportEnv } from "@/lib/test/report-env";
import { computeGauge } from "./compute";
import type { GaugeReads } from "./reads";
import { SampleCache } from "./sample-cache";
import { at, news, pool, token } from "./test-helpers";

const iso = (minutes: number) => new Date(at(minutes) * 1000).toISOString();
const OWN = token("JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN");
const NEAR = token("Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB");
const OWN_POOL = "Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE";
const NEAR_POOL = "5rCf1DM8LjKTw4YqhnoLcngyZYeNnQqztScTogYHAS6";

function config(overrides: Record<string, string> = {}): AppConfig {
  return parseConfig({ ...reportEnv, GAUGE_MIN_SAMPLE: "3", ...overrides });
}

function newsOf(coin: PoolToken, id: number, overrides: Partial<NewsItem> = {}): NewsItem {
  return news(id, {
    coinEntities: [{ name: coin.name, symbol: coin.symbol, canonicalId: coin.symbol, confidence: 1 }],
    ...overrides,
  });
}

/** 100 at minute 0 rising to 110 at minute 60, one candle a minute: a tenth of the move every 6 minutes. */
const RISING: Ohlcv = {
  candles: Array.from({ length: 90 }, (_, minute) => {
    const open = (100 + minute / 6).toString();
    return { time: at(minute), open, high: open, low: open, close: open, volume: "1" };
  }),
};

const NEWEST = 500;
const NOW = new Date(at(NEWEST + 14) * 1000);
const WINDOW = { from: new Date(at(-1000) * 1000), to: NOW };

/** Past items published at minute 0, ingested at minute 1; the newest item of OWN is ingested 14 minutes before now. */
function reads(overrides: Partial<GaugeReads> = {}): GaugeReads {
  const bySymbol = new Map<string, NewsItem[]>([
    [
      OWN.symbol,
      [newsOf(OWN, 100, { publishedAt: iso(NEWEST - 1), ingestedAt: iso(NEWEST) }), newsOf(OWN, 1), newsOf(OWN, 2)],
    ],
    [NEAR.symbol, [newsOf(NEAR, 3), newsOf(NEAR, 4)]],
  ]);
  return {
    tokenPools: vi.fn(async () => [pool(OWN, "1000", OWN_POOL)]),
    trendingPools: vi.fn(async () => [pool(NEAR, "2000", NEAR_POOL)]),
    topPools: vi.fn(async () => []),
    news: vi.fn(async (symbol: string) => bySymbol.get(symbol) ?? []),
    candles: vi.fn(async () => RISING),
    ...overrides,
  };
}

const context = (r: GaugeReads, overrides: Partial<Parameters<typeof computeGauge>[1]> = {}) => ({
  config: config(),
  reads: r,
  now: NOW,
  window: WINDOW,
  ...overrides,
});

describe("computeGauge", () => {
  it("gives the age, the median share done at that age and the sample", async () => {
    const gauge = await computeGauge(OWN.address, context(reads()));
    // 14 minutes after an ingest at minute 1 is minute 15: 102.5 of a move from 100 to 110.
    expect(gauge).toMatchObject({
      status: "ready",
      symbol: OWN.symbol,
      ageSeconds: 14 * 60,
      newest: { id: 100 },
      sample: { size: 4, tokens: [OWN.symbol, NEAR.symbol] },
      medianShare: "0.25",
    });
  });

  it("reads no sample when the newest news is older than the horizon", async () => {
    const r = reads();
    const late = new Date(at(NEWEST + 60) * 1000);
    const gauge = await computeGauge(OWN.address, context(r, { now: late }));
    expect(gauge).toMatchObject({ status: "past_horizon", ageSeconds: 60 * 60, horizonMinutes: 60 });
    expect(r.trendingPools).not.toHaveBeenCalled();
    expect(r.candles).not.toHaveBeenCalled();
  });

  it("withholds the median under the minimum and says how many items it has", async () => {
    const gauge = await computeGauge(OWN.address, context(reads(), { config: config({ GAUGE_MIN_SAMPLE: "5" }) }));
    expect(gauge).toMatchObject({
      status: "ready",
      medianShare: null,
      sample: { size: 4 },
      settings: { minSample: 5 },
    });
  });

  it("makes at most the configured number of candle calls", async () => {
    const r = reads();
    const gauge = await computeGauge(OWN.address, context(r, { config: config({ GAUGE_MAX_CANDLE_CALLS: "3" }) }));
    expect(r.candles).toHaveBeenCalledTimes(3);
    expect(gauge).toMatchObject({ sample: { size: 3 } });
  });

  it("leaves out a token whose pool liquidity is outside the band", async () => {
    const r = reads({ trendingPools: vi.fn(async () => [pool(NEAR, "5001", NEAR_POOL)]) });
    const gauge = await computeGauge(OWN.address, context(r));
    expect(gauge).toMatchObject({ sample: { size: 2, tokens: [OWN.symbol] } });
  });

  it("says so when the token has no news in the window", async () => {
    const gauge = await computeGauge(OWN.address, context(reads({ news: vi.fn(async () => []) })));
    expect(gauge).toMatchObject({ status: "no_news", reason: "none_in_window", symbol: OWN.symbol });
  });

  it("says so when Coingecko links the token to no listed coin", async () => {
    const unlisted = token("So11111111111111111111111111111111111111112", { coingeckoCoinId: undefined });
    const gauge = await computeGauge(
      unlisted.address,
      context(reads({ tokenPools: vi.fn(async () => [pool(unlisted, "1000", OWN_POOL)]) })),
    );
    expect(gauge).toMatchObject({ status: "no_news", reason: "no_listed_coin" });
  });

  it("says so when the token has no pool, or a pool with no liquidity", async () => {
    expect(await computeGauge(OWN.address, context(reads({ tokenPools: vi.fn(async () => []) })))).toMatchObject({
      status: "no_pool",
    });
    const dry = reads({ tokenPools: vi.fn(async () => [pool(OWN, null, OWN_POOL)]) });
    expect(await computeGauge(OWN.address, context(dry))).toMatchObject({ status: "no_pool" });
  });

  it("turns a news failure into an answer and lets a Coingecko failure through", async () => {
    const noRecording = reads({
      news: vi.fn(async () => Promise.reject(new AnglerError("fixture", "/v1/news", "none"))),
    });
    expect(await computeGauge(OWN.address, context(noRecording))).toMatchObject({
      status: "news_unavailable",
      reason: "no_news_recording",
    });
    const down = reads({
      candles: vi.fn(async () => Promise.reject(new CoingeckoError("http", "/ohlcv", "boom", 500))),
    });
    await expect(computeGauge(OWN.address, context(down))).rejects.toBeInstanceOf(CoingeckoError);
  });

  it("builds one sample for a token and its liquidity band while the cache holds it", async () => {
    const r = reads();
    const cache = new SampleCache(60_000);
    await computeGauge(OWN.address, context(r, { cache }));
    await computeGauge(OWN.address, context(r, { cache }));
    expect(r.trendingPools).toHaveBeenCalledTimes(1);
  });
});
