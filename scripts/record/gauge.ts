import { fetchLive, parseResponse } from "@/lib/angler/client";
import { AnglerError } from "@/lib/angler/errors";
import { writeFixture } from "@/lib/angler/fixtures";
import { type NewsItem, newsPageSchema, newsPageWireSchema } from "@/lib/angler/news";
import { ohlcvSchema } from "@/lib/coingecko/ohlcv";
import { poolListSchema } from "@/lib/coingecko/pool";
import { tokenPoolsRequest, tokenPoolsSchema } from "@/lib/coingecko/token-pools";
import type { FixtureManifest } from "@/lib/coingecko/manifest";
import type { AppConfig } from "@/lib/config";
import { computeGauge } from "@/lib/gauge/compute";
import type { GaugeReads, NewsWindow } from "@/lib/gauge/reads";
import { gaugeNewsRequest, gaugeTopPoolsRequest, gaugeTrendingRequest } from "@/lib/gauge/requests";
import { getOrNull } from "@/lib/report/ingest/get-or-null";
import { NEWS_REQUEST_INTERVAL_MS } from "./criteria";
import type { Recorder } from "./recorder";
import { retryOnRateLimit, sleep } from "./retry";

const MS_PER_DAY = 86_400_000;

function isRateLimited(error: unknown): boolean {
  return error instanceof AnglerError && error.kind === "rate_limit";
}

/**
 * The reads of the gauge, each recorded as it is made. The news of a symbol is read once per run, because the card's
 * token and the tokens of similar liquidity share symbols. A candle series Coingecko answers with 404 is not recorded:
 * the gauge's own read of it finds no file in demo mode and treats that as "no candles", as it does here.
 */
function recordingReads(recorder: Recorder, config: AppConfig, fixturesDir: string): GaugeReads {
  const network = config.coingecko.network;
  const news = new Map<string, Promise<NewsItem[]>>();
  let newsCalls = 0;
  async function readNews(symbol: string, window: NewsWindow): Promise<NewsItem[]> {
    if (newsCalls > 0) await sleep(NEWS_REQUEST_INTERVAL_MS);
    newsCalls += 1;
    const request = gaugeNewsRequest(symbol, window);
    const body = await retryOnRateLimit(() => fetchLive(request, config), isRateLimited);
    const stored = parseResponse(request, newsPageWireSchema, body);
    await writeFixture(request, stored, fixturesDir);
    return parseResponse(request, newsPageSchema, stored).items;
  }
  return {
    tokenPools: (token) => recorder.record(tokenPoolsRequest(network, { tokenAddress: token }), tokenPoolsSchema),
    trendingPools: () => recorder.record(gaugeTrendingRequest(network), poolListSchema),
    topPools: () => recorder.record(gaugeTopPoolsRequest(network), poolListSchema),
    news: (symbol, window) => {
      const found = news.get(symbol) ?? readNews(symbol, window);
      news.set(symbol, found);
      return found;
    },
    candles: (request) => getOrNull(recorder.record(request, ohlcvSchema)),
  };
}

/**
 * Computes the gauge of each demo token with the server's own computation on recording reads, so the requests it makes
 * are the ones the card makes in demo mode. The manifest gets the window (its end is the card's "now") and the
 * outcome of each token. Returns null without ANGLER_API_KEY: the rest of the recording stays valid, and the card says
 * the news is not recorded. Quote assets are left out: the card does not show a gauge for them.
 */
export async function recordGauge(
  recorder: Recorder,
  config: AppConfig,
  fixturesDir: string,
  tokens: readonly { address: string; symbol: string }[],
  now: Date,
): Promise<FixtureManifest["gauge"]> {
  if (config.angler.apiKey === undefined) {
    console.log("ANGLER_API_KEY is empty: the gauge is not recorded.");
    return null;
  }
  const window = { from: new Date(now.getTime() - config.gauge.lookbackDays * MS_PER_DAY), to: now };
  const reads = recordingReads(recorder, config, fixturesDir);
  // The recorder spaces its calls by time, so reads run one at a time.
  const serial: AppConfig = { ...config, report: { ...config.report, concurrency: 1 } };
  const recorded: NonNullable<FixtureManifest["gauge"]>["tokens"] = [];
  for (const { address, symbol } of tokens) {
    if (config.quoteAssetAddresses.includes(address)) continue;
    const gauge = await computeGauge(address, { config: serial, reads, now, window });
    const detail =
      gauge.status === "ready" ? `, ${gauge.sample.size} past items on ${gauge.sample.tokens.length} tokens` : "";
    console.log(`Gauge ${symbol}: ${gauge.status}${detail}`);
    recorded.push({ address, symbol, status: gauge.status });
  }
  return { window: { from: window.from.toISOString(), to: window.to.toISOString() }, tokens: recorded };
}
