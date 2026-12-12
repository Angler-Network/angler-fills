import { headlineFields } from "@/lib/angler/article";
import "server-only";
import { anglerProvenance } from "@/lib/angler/provenance";
import { coingeckoGet } from "@/lib/coingecko/client";
import { coingeckoProvenance } from "@/lib/coingecko/provenance";
import { tokenPoolsRequest } from "@/lib/coingecko/token-pools";
import { readRecordedManifest } from "@/lib/coingecko/manifest";
import { type AppConfig, getConfig } from "@/lib/config";
import type { Provenance } from "@/lib/provenance";
import { readScaledPricing } from "@/lib/spot/scaled-pricing";
import { MS_PER_SECOND } from "@/lib/time";
import type { BacktestResponse } from "@/lib/headline/api";
import { runBacktest } from "@/lib/headline/backtest";
import { highestImportance, suggestMinImportance } from "@/lib/headline/suggest";
import type { BacktestInput, Rule } from "@/lib/headline/types";
import { HeadlineDataError } from "./data-error";
import { toNewsInput } from "./news-input";
import { articlesById, splitByCandleSpan } from "./news-span";
import { readBacktest } from "./read-backtest";
import { highestImportanceAvailable } from "./read-news";
import { readTokenCoin, type TokenRead } from "./read-market";
import { backtestCandles } from "./scaled-candles";
import { timedGet } from "./timed-get";
import { studyViews } from "./study-views";
import { backtestWindow, type HeadlineWindow } from "./window";

const POOL_SOURCE = {
  source: "token pools",
  endpoint: "/onchain/networks/{network}/tokens/{token}/pools",
};

const BACKTEST_SOURCE = {
  source: "token pools + pool OHLCV",
  endpoint: "/onchain/networks/{network}/tokens/{token}/pools, /pools/{pool}/ohlcv/minute",
};

type Recording = { asOf: Date; newsMinImportance: number; unavailable: string | undefined };

/**
 * Live: now, and Angler is asked for the rule's minimum. Demo mode: the time of the recording, because the time is part of
 * the requests that name the fixtures, and the importance the news was recorded for; a rule below it has no news.
 */
async function recording(rule: Rule, config: AppConfig, now: Date): Promise<Recording> {
  if (!config.demoMode) return { asOf: now, newsMinImportance: rule.minImportance, unavailable: undefined };
  const manifest = await readRecordedManifest();
  const recorded = manifest.headline.find(({ mint }) => mint === rule.token);
  if (recorded === undefined) {
    return {
      asOf: new Date(manifest.recordedAt),
      newsMinImportance: config.headline.defaults.minImportance,
      unavailable: "The demo has no recorded news for this token. Pick a recorded token, or use live mode.",
    };
  }
  const floor = recorded.minImportance;
  return {
    asOf: new Date(recorded.recordedAt),
    newsMinImportance: floor,
    unavailable:
      rule.minImportance < floor
        ? `The demo recorded the news of importance ${floor} and above. Use a minimum of ${floor} or more, or live mode for a lower one.`
        : undefined,
  };
}

/** Live only: the demo's news is recorded for one importance. Asks Angler once when the rule's minimum found nothing. */
async function offerLowerMinimum(
  news: { fetched: number; unavailable: string | null },
  rule: Rule,
  found: TokenRead,
  window: HeadlineWindow,
  config: AppConfig,
): Promise<BacktestResponse["suggestion"]> {
  if (config.demoMode || news.fetched > 0 || news.unavailable !== null || rule.minImportance === 0) return null;
  const highest = await highestImportanceAvailable(found.token, found.coin, window, config);
  return highest === null || highest >= rule.minImportance ? null : { minImportance: highest, trades: null };
}

/**
 * Reads the pool, the news, the candle windows and the SOL price of the rule's token and runs the backtest. The reads are
 * the ones the recorder makes (`readTokenCoin`, `readBacktest`), so demo mode finds every fixture it asks for.
 * Throws `HeadlineDataError` when the token has no pool or the pool no liquidity, and `HeadlineInputError` for an invalid rule.
 */
export async function buildBacktest(
  rule: Rule,
  config: AppConfig = getConfig(),
  now = new Date(),
): Promise<BacktestResponse> {
  const { asOf, newsMinImportance, unavailable } = await recording(rule, config, now);
  const window = backtestWindow(asOf, config.headline.newsDays);
  // The mint read does not wait for the Coingecko reads; it never rejects.
  const pricingRead = readScaledPricing(rule.token, config);
  const read = timedGet(
    (request, schema) => coingeckoGet(request, schema, config),
    tokenPoolsRequest(config.coingecko.network, { tokenAddress: rule.token }).path,
  );
  const found = await readTokenCoin(rule.token, config, read.get);
  if (found === null) throw new HeadlineDataError("no_pool", "Coingecko lists no pool for this token.");
  const { pool, poolNotice, token, coin } = found;
  if (pool.reserveInUsd === null) {
    throw new HeadlineDataError(
      "no_liquidity",
      "Coingecko gives no liquidity for this token's pool, so the cost cannot be estimated.",
    );
  }
  // The backtest is recorded on its own (`--headline-only`), later than the rest of the fixtures, so demo mode reports its time.
  const recordedAtAsOf = (provenance: Provenance): Provenance =>
    config.demoMode ? { ...provenance, readAt: asOf.toISOString() } : provenance;
  const { news, candles, sol } = await readBacktest(found, config, {
    window,
    newsMinImportance,
    get: read.get,
    newsUnavailable: unavailable,
  });
  const readTimes = read.times();
  const { inside, before } = splitByCandleSpan(news.items, candles.coveredFrom);
  const scaled = backtestCandles(
    pool,
    token.address,
    candles.candles,
    await pricingRead,
    config,
    Math.floor(asOf.getTime() / MS_PER_SECOND),
  );

  const engineInput: BacktestInput = {
    rule,
    news: inside.map(toNewsInput),
    pool: { address: pool.address, liquidityUsd: pool.reserveInUsd },
    candles: scaled.candles,
    cost: { networkFeeLamports: config.networkFeeEstimateLamports, solPriceUsd: sol?.priceUsd ?? null },
    maxGapMinutes: config.marketPriceMaxGapMinutes,
  };
  const result = runBacktest(engineInput);

  const suggestion =
    suggestMinImportance(engineInput, result) ?? (await offerLowerMinimum(news, rule, found, window, config));
  const byId = articlesById(inside);
  const articles: BacktestResponse["articles"] = {};
  for (const trade of result.trades) {
    const item = byId.get(trade.newsId);
    if (item === undefined) continue;
    const { url, publishedAt, ingestedAt, importanceScore } = item;
    articles[trade.newsId] = {
      ...headlineFields(item, token.symbol),
      url: url ?? null,
      publishedAt,
      ingestedAt,
      importanceScore,
    };
  }
  return {
    provenance: await recordedAtAsOf(await coingeckoProvenance(config, BACKTEST_SOURCE, asOf, readTimes.oldest)),
    poolProvenance: await recordedAtAsOf(await coingeckoProvenance(config, POOL_SOURCE, asOf, readTimes.pools)),
    newsProvenance: anglerProvenance(config, asOf),
    token: { address: token.address, symbol: token.symbol, coinName: coin?.name ?? null },
    pool: {
      address: pool.address,
      name: pool.name,
      dex: pool.dex?.name ?? null,
      notice: poolNotice ?? null,
      transactionsH24: pool.transactionsH24,
      ...(scaled.scaledUi && { scaledUi: scaled.scaledUi }),
    },
    news: {
      from: window.from.toISOString(),
      to: window.to.toISOString(),
      coveredFrom: news.coveredFrom,
      truncated: news.truncated,
      fetched: news.fetched,
      named: news.named,
      minCoinConfidence: config.headline.minCoinConfidence,
      askedMinImportance: newsMinImportance,
      pageLimit: config.headline.newsMaxPages,
      matched: news.items.length,
      beforeCandles: before,
      unavailable: news.unavailable,
      highestImportance: highestImportance(engineInput.news),
    },
    candles: {
      coveredFrom: candles.coveredFrom,
      coveredTo: candles.coveredTo,
      count: candles.candles.length,
      windows: candles.windows,
    },
    sol: sol && {
      priceUsd: sol.priceUsd,
      candleTime: sol.candleTime,
      poolName: sol.pool.name,
      poolAddress: sol.pool.address,
    },
    networkFeeLamports: config.networkFeeEstimateLamports,
    minTrades: config.headline.minTrades,
    suggestion,
    ...studyViews(engineInput, result, config),
    articles,
    result,
  };
}
