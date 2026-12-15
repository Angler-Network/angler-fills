import { fetchLive, parseResponse } from "@/lib/angler/client";
import { AnglerError } from "@/lib/angler/errors";
import { writeFixture } from "@/lib/angler/fixtures";
import { type NewsItem, newsPageSchema, newsPageWireSchema } from "@/lib/angler/news/news";
import { ohlcvSchema } from "@/lib/coingecko/endpoints/ohlcv";
import { poolListSchema } from "@/lib/coingecko/endpoints/pool";
import { tokenPoolsRequest, tokenPoolsSchema } from "@/lib/coingecko/endpoints/token-pools";
import type { FixtureManifest } from "@/lib/coingecko/recording/manifest";
import type { AppConfig } from "@/lib/config/config";
import { computeGauge, prepare } from "@/lib/late-gauge/compute";
import { assertWithinCandleReach, type DemoToken, pickGaugeTime } from "@/scripts/record/stages/gauge-time";
import type { GaugeReads, NewsWindow } from "@/lib/late-gauge/reads";
import { gaugeNewsRequest, gaugeTopPoolsRequest, gaugeTrendingRequest } from "@/lib/late-gauge/requests";
import { MS_PER_DAY } from "@/lib/shared/time";
import { getOrNull } from "@/lib/coingecko/get-or-null";
import { NEWS_REQUEST_INTERVAL_MS } from "../criteria";
import type { Recorder } from "../recorder";
import { retryOnRateLimit, sleep } from "../retry";

function isRateLimited(error: unknown): boolean {
  return error instanceof AnglerError && error.kind === "rate_limit";
}

/**
 * The reads of the gauge. With `save`, each is recorded as it is made, and the news of a symbol is read once per window
 * and run, because the card's token and the tokens of similar liquidity share symbols. Without `save` (the search for
 * the gauge time) nothing is written, so no fixture is left that the card never reads. A news read that fails stops the
 * recording, as in `recordNews`: the gauge would otherwise be recorded as news_unavailable, with no news fixture. A candle series Coingecko answers
 * with 404 is not recorded: the gauge's own read of it finds no file in demo mode and treats that as "no candles".
 */
function recordingReads(recorder: Recorder, config: AppConfig, fixturesDir: string, save: boolean): GaugeReads {
  const network = config.coingecko.network;
  const news = new Map<string, Promise<NewsItem[]>>();
  let newsCalls = 0;
  async function readNews(symbol: string, window: NewsWindow): Promise<NewsItem[]> {
    if (newsCalls > 0) await sleep(NEWS_REQUEST_INTERVAL_MS);
    newsCalls += 1;
    const request = gaugeNewsRequest(symbol, window);
    try {
      const body = await retryOnRateLimit(() => fetchLive(request, config), isRateLimited);
      const stored = parseResponse(request, newsPageWireSchema, body);
      if (save) await writeFixture(request, stored, fixturesDir);
      return parseResponse(request, newsPageSchema, stored).items;
    } catch (error) {
      // Not an AnglerError: `computeGauge` would turn that into a news_unavailable status and the run would record it.
      if (error instanceof AnglerError)
        throw new Error(`The news of ${symbol} was not read. ${error.message}`, { cause: error });
      throw error;
    }
  }
  return {
    tokenPools: (token) => recorder.record(tokenPoolsRequest(network, { tokenAddress: token }), tokenPoolsSchema),
    trendingPools: () => recorder.record(gaugeTrendingRequest(network), poolListSchema),
    topPools: () => recorder.record(gaugeTopPoolsRequest(network), poolListSchema),
    news: (symbol, window) => {
      const key = `${symbol}|${window.from.toISOString()}|${window.to.toISOString()}`;
      const found = news.get(key) ?? readNews(symbol, window);
      news.set(key, found);
      return found;
    },
    candles: (request) => getOrNull(recorder.record(request, ohlcvSchema)),
  };
}

type RecordableToken = { address: string; symbol: string };

/** The newest non-late news of each demo token as of the recording, read without saving it. */
async function newestNewsOfTokens(
  recorder: Recorder,
  config: AppConfig,
  fixturesDir: string,
  tokens: readonly RecordableToken[],
  recordedAt: Date,
): Promise<DemoToken[]> {
  const reads = recordingReads(recorder, config, fixturesDir, false);
  const window = { from: new Date(recordedAt.getTime() - config.gauge.lookbackDays * MS_PER_DAY), to: recordedAt };
  const found: DemoToken[] = [];
  for (const { address, symbol } of tokens) {
    const prepared = await prepare(address, { config, reads, now: recordedAt, window, recorded: true });
    found.push({ address, symbol, newest: prepared.kind === "news" ? prepared.newest : null });
  }
  return found;
}

/**
 * Computes the gauge of each demo token with the server's own computation on recording reads, so the requests it makes
 * are the ones the card makes in demo mode. The gauge time is picked from the data (`pickGaugeTime`), and the manifest
 * gets its window (the end is the card's "now"), how it was picked and the outcome of each token. Returns null without
 * ANGLER_API_KEY: the rest of the recording stays valid, and the card says the news is not recorded. Quote assets are
 * left out: the card does not show a gauge for them.
 */
export async function recordGauge(
  recorder: Recorder,
  config: AppConfig,
  fixturesDir: string,
  tokens: readonly RecordableToken[],
  recordedAt: Date,
): Promise<FixtureManifest["gauge"]> {
  if (config.angler.apiKey === undefined) {
    console.log("ANGLER_API_KEY is empty: the gauge is not recorded.");
    return null;
  }
  const demoTokens = tokens.filter((token) => !config.quoteAssetAddresses.includes(token.address));
  const searched = await newestNewsOfTokens(recorder, config, fixturesDir, demoTokens, recordedAt);
  const { at, pickedBy } = pickGaugeTime(searched, recordedAt, config.gauge);
  assertWithinCandleReach(at, recordedAt, config.gauge.candleReachDays);
  console.log(`Gauge time ${at.toISOString()}: ${pickedBy}`);
  const window = { from: new Date(at.getTime() - config.gauge.lookbackDays * MS_PER_DAY), to: at };
  const reads = recordingReads(recorder, config, fixturesDir, true);
  // The recorder spaces its calls by time, so reads run one at a time.
  const serial: AppConfig = { ...config, report: { ...config.report, concurrency: 1 } };
  const recorded: NonNullable<FixtureManifest["gauge"]>["tokens"] = [];
  for (const { address, symbol } of demoTokens) {
    const gauge = await computeGauge(address, { config: serial, reads, now: at, window, recorded: true });
    const detail =
      gauge.status === "ready" ? `, ${gauge.sample.size} past items on ${gauge.sample.tokens.length} tokens` : "";
    console.log(`Gauge ${symbol}: ${gauge.status}${detail}`);
    recorded.push({ address, symbol, status: gauge.status });
  }
  return {
    window: { from: window.from.toISOString(), to: window.to.toISOString() },
    pickedBy,
    tokens: recorded,
  };
}
