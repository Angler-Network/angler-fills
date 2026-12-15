import { describe, expect, it, vi } from "vitest";
import { AnglerError } from "@/lib/angler/errors";
import type { NewsItem } from "@/lib/angler/news/news";
import { CoingeckoError } from "@/lib/coingecko/errors";
import type { Ohlcv } from "@/lib/coingecko/endpoints/ohlcv";
import type { PoolToken } from "@/lib/coingecko/endpoints/pool";
import { type AppConfig, parseConfig } from "@/lib/config/config";
import { reportEnv } from "@/tests/support/report-env";
import { computeGauge, createGaugeCache } from "./compute";
import type { GaugeReads } from "./reads";
import { at, news, pool, token } from "@/tests/support/gauge-helpers";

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
    equityEntities: [],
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
  recorded: false,
  ...overrides,
});

describe("computeGauge", () => {
  it("gives the age, the median share done at that age and the sample", async () => {
    const gauge = await computeGauge(OWN.address, context(reads()));
    // 14 minutes after an ingest at minute 1 is minute 15: 102.5 of a move from 100 to 110.
    expect(gauge).toMatchObject({
      status: "ready",
      ageSeconds: 14 * 60,
      newest: { id: 100 },
      sample: { size: 4, tokens: [{ mint: OWN.address }, { mint: NEAR.address }] },
      medianShare: "0.25",
    });
  });

  it("counts an article that names two tokens once", async () => {
    const shared = reads({
      news: vi.fn(async (symbol: string) =>
        symbol === OWN.symbol
          ? [newsOf(OWN, 100, { publishedAt: iso(NEWEST - 1), ingestedAt: iso(NEWEST) }), newsOf(OWN, 1)]
          : [newsOf(NEAR, 1), newsOf(NEAR, 4)],
      ),
    });
    expect(await computeGauge(OWN.address, context(shared))).toMatchObject({ sample: { size: 2 } });
  });

  it("withholds the median under the minimum and says how many items it has", async () => {
    const gauge = await computeGauge(OWN.address, context(reads(), { config: config({ GAUGE_MIN_SAMPLE: "5" }) }));
    expect(gauge).toMatchObject({ status: "ready", medianShare: null, sample: { size: 4 } });
  });

  it("makes at most the configured number of candle calls", async () => {
    const r = reads();
    const gauge = await computeGauge(OWN.address, context(r, { config: config({ GAUGE_MAX_CANDLE_CALLS: "3" }) }));
    expect(r.candles).toHaveBeenCalledTimes(3);
    expect(gauge).toMatchObject({ sample: { size: 3 } });
  });

  it("leaves out a token whose pool liquidity is outside the band", async () => {
    const r = reads({ trendingPools: vi.fn(async () => [pool(NEAR, "5001", NEAR_POOL)]) });
    expect(await computeGauge(OWN.address, context(r))).toMatchObject({
      sample: { size: 2, tokens: [{ mint: OWN.address }] },
    });
  });

  it("reads no sample when the newest news is older than the horizon", async () => {
    const r = reads();
    const gauge = await computeGauge(OWN.address, context(r, { now: new Date(at(NEWEST + 60) * 1000) }));
    expect(gauge).toMatchObject({ status: "past_horizon", ageSeconds: 60 * 60 });
    expect(r.trendingPools).not.toHaveBeenCalled();
    expect(r.candles).not.toHaveBeenCalled();
  });

  it("answers without a gauge when there is nothing to measure", async () => {
    const unlisted = token("So11111111111111111111111111111111111111112", { coingeckoCoinId: undefined });
    const cases: [string, GaugeReads, object][] = [
      [OWN.address, reads({ news: vi.fn(async () => []) }), { status: "no_news", reason: "none_in_window" }],
      [
        unlisted.address,
        reads({ tokenPools: vi.fn(async () => [pool(unlisted, "1000", OWN_POOL)]) }),
        { status: "no_news", reason: "no_listed_coin" },
      ],
      [OWN.address, reads({ tokenPools: vi.fn(async () => []) }), { status: "no_pool" }],
      [OWN.address, reads({ tokenPools: vi.fn(async () => [pool(OWN, null, OWN_POOL)]) }), { status: "no_pool" }],
      [
        OWN.address,
        reads({ news: vi.fn(async () => Promise.reject(new AnglerError("fixture", "/v1/news", "none"))) }),
        { status: "news_unavailable", reason: "no_news_recording" },
      ],
    ];
    for (const [mint, r, expected] of cases) {
      expect(await computeGauge(mint, context(r))).toMatchObject(expected);
    }
  });

  it("lets a Coingecko failure through, so it is not shown as an answer", async () => {
    const down = reads({
      candles: vi.fn(async () => Promise.reject(new CoingeckoError("http", "/ohlcv", "boom", 500))),
    });
    await expect(computeGauge(OWN.address, context(down))).rejects.toBeInstanceOf(CoingeckoError);
  });

  it("reads the token and its news once while the cache holds them, and builds one sample", async () => {
    const r = reads();
    const cache = createGaugeCache(config());
    await computeGauge(OWN.address, context(r, { cache }));
    await computeGauge(OWN.address, context(r, { cache }));
    expect(r.tokenPools).toHaveBeenCalledTimes(1);
    expect(r.news).toHaveBeenCalledTimes(2);
    expect(r.trendingPools).toHaveBeenCalledTimes(1);
  });

  it("asks to admit each uncached read (the token, then the sample) and no cached answer", async () => {
    const admit = vi.fn();
    const cache = createGaugeCache(config());
    await computeGauge(OWN.address, context(reads(), { cache, admit }));
    expect(admit).toHaveBeenCalledTimes(2);
    await computeGauge(OWN.address, context(reads(), { cache, admit }));
    expect(admit).toHaveBeenCalledTimes(2);
  });

  it("makes no read when admit refuses", async () => {
    const r = reads();
    const refuse = () => {
      throw new Error("busy");
    };
    await expect(
      computeGauge(OWN.address, context(r, { cache: createGaugeCache(config()), admit: refuse })),
    ).rejects.toThrow("busy");
    expect(r.tokenPools).not.toHaveBeenCalled();
  });
});
