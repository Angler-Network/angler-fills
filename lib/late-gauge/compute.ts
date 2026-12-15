import { headlineFields } from "@/lib/angler/news/article";
import { AnglerError } from "@/lib/angler/errors";
import { isPastNewsAge } from "@/lib/angler/news/news-age";
import type { NewsItem } from "@/lib/angler/news/news";
import { newsForToken } from "@/lib/angler/news/token-match";
import type { Pool, PoolToken } from "@/lib/coingecko/endpoints/pool";
import type { AppConfig } from "@/lib/config/config";
import { parseDecimal } from "@/lib/shared/money";
import { MS_PER_MINUTE, MS_PER_SECOND } from "@/lib/shared/time";
import { unavailableReason } from "@/lib/report/ingest/latency/latency-news";
import type { Gauge, GaugeReady } from "./api";
import type { GaugeReads, NewsWindow } from "./reads";
import { buildSample, gaugeParams, type Sample } from "./math/sample";
import { newestNews } from "./math/select";
import { summarize } from "./math/summary";
import { TtlCache } from "@/lib/shared/async/ttl-cache";

/** What is read for the card's own token before any sample: its pool, its news and the newest item. */
export type Prepared =
  | { kind: "no_pool" }
  | { kind: "no_news"; symbol: string; reason: "no_listed_coin" | "none_in_window" }
  | { kind: "news"; own: OwnToken; ownNews: NewsItem[]; newest: NewsItem };

export type GaugeCache = { prepared: TtlCache<Prepared>; samples: TtlCache<Sample> };

/** Both reads are kept for `cacheMinutes`; a failed read for `failureCacheSeconds`. */
export function createGaugeCache(config: AppConfig): GaugeCache {
  const { cacheMinutes, failureCacheSeconds, cacheMaxEntries } = config.gauge;
  const ttl = cacheMinutes * MS_PER_MINUTE;
  const failureTtl = failureCacheSeconds * MS_PER_SECOND;
  return {
    prepared: new TtlCache(ttl, failureTtl, cacheMaxEntries),
    samples: new TtlCache(ttl, failureTtl, cacheMaxEntries),
  };
}

export type GaugeContext = {
  config: AppConfig;
  reads: GaugeReads;
  /** The time the age is counted to: now live, the gauge time of the recording in demo mode. */
  now: Date;
  /** The news is read for this window. In demo mode: the window the recorder used, because it names the fixture. */
  window: NewsWindow;
  /** True in demo mode: `now` is the time of a recording, not the current time. */
  recorded: boolean;
  /** Without a cache every call reads on its own, as the recorder wants. */
  cache?: GaugeCache;
  /** Called before each uncached read of a token or of a sample; it may throw to stop the read (the live cap). Cached answers do not call it. */
  admit?: () => void;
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

function newestOf(item: NewsItem, symbol: string): GaugeReady["newest"] {
  return {
    id: item.id,
    ...headlineFields(item, symbol),
    url: item.url ?? null,
    importanceScore: item.importanceScore,
    publishedAt: item.publishedAt,
    ingestedAt: item.ingestedAt,
  };
}

export async function prepare(mint: string, { reads, now, window }: GaugeContext): Promise<Prepared> {
  const own = ownToken((await reads.tokenPools(mint))[0], mint);
  if (own === null) return { kind: "no_pool" };
  const { token } = own;
  if (token.coingeckoCoinId === undefined) return { kind: "no_news", symbol: token.symbol, reason: "no_listed_coin" };
  const ownNews = newsForToken(await reads.news(token.symbol, window), token);
  const newest = newestNews(ownNews, now);
  if (newest === null) return { kind: "no_news", symbol: token.symbol, reason: "none_in_window" };
  return { kind: "news", own, ownNews, newest };
}

/**
 * "Am I late?" for one token: the age of its newest news, and the median share of the move that was done at that age
 * for past news of similar importance on tokens of similar liquidity. A news failure (no key, no recording, Angler
 * down) is an answer, not an error: the rest of the swap card does not depend on it. Any Coingecko failure throws.
 */
export async function computeGauge(mint: string, context: GaugeContext): Promise<Gauge> {
  const { config, reads, now, window, cache, recorded, admit } = context;
  const asOf = now.toISOString();
  try {
    const prepared = await (cache === undefined
      ? prepare(mint, context)
      : cache.prepared.get(mint, () => {
          admit?.();
          return prepare(mint, context);
        }));
    if (prepared.kind === "no_pool") return { status: "no_pool", asOf };
    if (prepared.kind === "no_news") {
      return {
        status: "no_news",
        asOf,
        symbol: prepared.symbol,
        reason: prepared.reason,
        windowFrom: window.from.toISOString(),
      };
    }
    const { own, ownNews, newest } = prepared;
    const { token, liquidityUsd } = own;
    const params = gaugeParams(config);
    const ageMs = now.getTime() - Date.parse(newest.ingestedAt);
    const ageSeconds = Math.max(0, Math.floor(ageMs / MS_PER_SECOND));
    // Every past item counts a move as done from the end of its horizon, and an age this long is past it for all of them.
    if (isPastNewsAge(ageMs, params.horizonMinutes)) {
      return {
        status: "past_horizon",
        asOf,
        symbol: token.symbol,
        newest: newestOf(newest, token.symbol),
        ageSeconds,
        horizonMinutes: params.horizonMinutes,
      };
    }
    const build = () => {
      admit?.();
      return buildSample({ own, ownNews, newest, now, window }, reads, config);
    };
    const key = `${mint}|${liquidityBucket(liquidityUsd, config.gauge.liquidityBand)}|${newest.id}`;
    const sample = await (cache === undefined ? build() : cache.samples.get(key, build));
    const summary = summarize(sample.items, ageSeconds, params);
    return {
      status: "ready",
      asOf,
      recorded,
      symbol: token.symbol,
      newest: newestOf(newest, token.symbol),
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
