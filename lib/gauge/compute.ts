import { AnglerError } from "@/lib/angler/errors";
import type { NewsItem } from "@/lib/angler/news";
import { newsForToken } from "@/lib/angler/token-match";
import type { Pool, PoolToken } from "@/lib/coingecko/pool";
import type { AppConfig } from "@/lib/config";
import { parseDecimal } from "@/lib/money";
import { SECONDS_PER_MINUTE } from "@/lib/report/market-price";
import { unavailableReason } from "@/lib/report/ingest/latency-news";
import type { Gauge, GaugeReady } from "./api";
import type { GaugeReads, NewsWindow } from "./reads";
import { buildSample, gaugeParams } from "./sample";
import type { SampleCache } from "./sample-cache";
import { newestNews } from "./select";
import { summarize } from "./summary";

const MS_PER_SECOND = 1000;

export type GaugeContext = {
  config: AppConfig;
  reads: GaugeReads;
  /** The time the age is counted to: now live, the recording time in demo mode. */
  now: Date;
  /** The news is read for this window. In demo mode: the window the recorder used, because it names the fixture. */
  window: NewsWindow;
  /** Without a cache every call builds its own sample, as the recorder wants. */
  cache?: SampleCache;
};

type OwnToken = { token: PoolToken; poolAddress: string; liquidityUsd: string };

/** The token of the pool with its liquidity, or null when the pool does not list the token or has no liquidity. */
function ownToken(pool: Pool | undefined, mint: string): OwnToken | null {
  const token = [pool?.baseToken, pool?.quoteToken].find((side) => side?.address === mint);
  const liquidity = pool?.reserveInUsd ?? null;
  if (token === undefined || liquidity === null || !parseDecimal(liquidity).gt(0)) return null;
  return { token, poolAddress: pool?.address ?? "", liquidityUsd: liquidity };
}

/**
 * Tokens of one liquidity band share a bucket: the liquidity's logarithm to the base of the band, rounded down. Two
 * reads a minute apart then name one sample, while a token whose pool grew tenfold does not reuse the old one.
 */
function liquidityBucket(liquidityUsd: string, band: string): string {
  return parseDecimal(liquidityUsd).log(parseDecimal(band)).floor().toFixed();
}

function newestOf(item: NewsItem): GaugeReady["newest"] {
  return {
    id: item.id,
    title: item.title,
    url: item.url ?? null,
    importanceScore: item.importanceScore,
    publishedAt: item.publishedAt,
    ingestedAt: item.ingestedAt,
  };
}

/**
 * "Am I late?" for one token: the age of its newest news, and the median share of the move that was done at that age
 * for past news of similar importance on tokens of similar liquidity. A news failure (no key, no recording, Angler
 * down) is an answer, not an error: the rest of the swap card does not depend on it. Any Coingecko failure throws.
 */
export async function computeGauge(mint: string, context: GaugeContext): Promise<Gauge> {
  const { config, reads, now, window, cache } = context;
  const asOf = now.toISOString();
  const own = ownToken((await reads.tokenPools(mint))[0], mint);
  if (own === null) return { status: "no_pool", asOf };
  const { token, liquidityUsd } = own;
  const noNews = (reason: "no_listed_coin" | "none_in_window"): Gauge => ({
    status: "no_news",
    asOf,
    symbol: token.symbol,
    reason,
    windowFrom: window.from.toISOString(),
  });
  if (token.coingeckoCoinId === undefined) return noNews("no_listed_coin");
  try {
    const ownNews = newsForToken(await reads.news(token.symbol, window), token);
    const newest = newestNews(ownNews, now);
    if (newest === null) return noNews("none_in_window");
    const params = gaugeParams(config);
    const ageSeconds = Math.max(0, Math.floor((now.getTime() - Date.parse(newest.ingestedAt)) / MS_PER_SECOND));
    // Every past item counts a move as done from the end of its horizon, and an age this long is past it for all of them.
    if (ageSeconds >= params.horizonMinutes * SECONDS_PER_MINUTE) {
      return {
        status: "past_horizon",
        asOf,
        symbol: token.symbol,
        newest: newestOf(newest),
        ageSeconds,
        horizonMinutes: params.horizonMinutes,
      };
    }
    const build = () => buildSample({ own, ownNews, newest, now, window }, reads, config);
    const key = `${mint}|${liquidityBucket(liquidityUsd, config.gauge.liquidityBand)}|${newest.id}`;
    const sample = await (cache === undefined ? build() : cache.get(key, build));
    const summary = summarize(sample.items, ageSeconds, params);
    return {
      status: "ready",
      asOf,
      symbol: token.symbol,
      newest: newestOf(newest),
      ageSeconds,
      sample: { size: summary.size, tokens: summary.tokens },
      medianShare: summary.medianShare,
      settings: {
        horizonMinutes: params.horizonMinutes,
        minMoveBps: params.minMoveBps,
        importanceBand: params.importanceBand,
        liquidityBand: params.liquidityBand,
        minSample: params.minSample,
      },
    };
  } catch (error) {
    const reason = error instanceof AnglerError ? unavailableReason(error) : null;
    if (reason === null) throw error;
    return { status: "news_unavailable", asOf, reason };
  }
}
