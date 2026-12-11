import { headlineFields } from "@/lib/angler/article";
import "server-only";
import { anglerProvenance } from "@/lib/angler/provenance";
import { coingeckoGet } from "@/lib/coingecko/client";
import { coingeckoProvenance } from "@/lib/coingecko/provenance";
import { tokenPoolsRequest } from "@/lib/coingecko/token-pools";
import { readRecordedManifest } from "@/lib/coingecko/manifest";
import { type AppConfig, getConfig } from "@/lib/config";
import { readScaledPricing } from "@/lib/spot/scaled-pricing";
import { MS_PER_SECOND } from "@/lib/time";
import type { BacktestResponse } from "@/lib/headline/api";
import { runBacktest } from "@/lib/headline/backtest";
import { highestImportance, suggestMinImportance } from "@/lib/headline/suggest";
import type { BacktestInput, Rule } from "@/lib/headline/types";
import { HeadlineDataError } from "./data-error";
import { toNewsInput } from "./news-input";
import { articlesById, splitByCandleSpan } from "./news-span";
import { readHeadlineMarket } from "./read-market";
import { readHeadlineNews } from "./read-news";
import { backtestCandles } from "./scaled-candles";
import { timedGet } from "./timed-get";
import { headlineWindow } from "./window";

const POOL_SOURCE = {
  source: "CG token pools",
  endpoint: "/onchain/networks/{network}/tokens/{token}/pools",
};

const BACKTEST_SOURCE = {
  source: "CG token pools + pool OHLCV",
  endpoint: "/onchain/networks/{network}/tokens/{token}/pools, /pools/{pool}/ohlcv/minute",
};

/** Live: now. Demo mode: the time of the recording, because the time is part of the requests that name the fixtures. */
async function readTime(config: AppConfig, now: Date): Promise<Date> {
  return config.demoMode ? new Date((await readRecordedManifest()).recordedAt) : now;
}

/**
 * Reads the pool, the candles, the SOL price and the news of the rule's token and runs the backtest. The reads are the
 * ones the recorder makes (`readHeadlineMarket`, `readHeadlineNews`), so demo mode finds every fixture it asks for.
 * Throws `HeadlineDataError` when the token has no pool or the pool no liquidity, and `HeadlineInputError` for an invalid rule.
 */
export async function buildBacktest(
  rule: Rule,
  config: AppConfig = getConfig(),
  now = new Date(),
): Promise<BacktestResponse> {
  const asOf = await readTime(config, now);
  const window = headlineWindow(asOf);
  // The mint read does not wait for the Coingecko reads; it never rejects.
  const pricingRead = readScaledPricing(rule.token, config);
  const read = timedGet(
    (request, schema) => coingeckoGet(request, schema, config),
    tokenPoolsRequest(config.coingecko.network, { tokenAddress: rule.token }).path,
  );
  const market = await readHeadlineMarket(rule.token, window, config, read.get);
  const readTimes = read.times();
  if (market === null) throw new HeadlineDataError("no_pool", "Coingecko lists no pool for this token.");
  const { pool, poolNotice, token, coin, candles, sol } = market;
  if (pool.reserveInUsd === null) {
    throw new HeadlineDataError(
      "no_liquidity",
      "Coingecko gives no liquidity for this token's pool, so the cost cannot be estimated.",
    );
  }
  const news = await readHeadlineNews(token, coin, window, config);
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
    provenance: await coingeckoProvenance(config, BACKTEST_SOURCE, asOf, readTimes.oldest),
    poolProvenance: await coingeckoProvenance(config, POOL_SOURCE, asOf, readTimes.pools),
    newsProvenance: anglerProvenance(config, asOf),
    token: { address: token.address, symbol: token.symbol, coinName: coin?.name ?? null },
    pool: {
      address: pool.address,
      name: pool.name,
      dex: pool.dex?.name ?? null,
      notice: poolNotice ?? null,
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
      matched: news.items.length,
      beforeCandles: before,
      unavailable: news.unavailable,
      highestImportance: highestImportance(engineInput.news),
    },
    candles: {
      coveredFrom: candles.coveredFrom,
      coveredTo: candles.coveredTo,
      count: candles.candles.length,
      cut: candles.cut,
      stoppedBy: candles.stoppedBy,
    },
    sol: sol && {
      priceUsd: sol.priceUsd,
      candleTime: sol.candleTime,
      poolName: sol.pool.name,
      poolAddress: sol.pool.address,
    },
    networkFeeLamports: config.networkFeeEstimateLamports,
    suggestion: suggestMinImportance(engineInput, result),
    articles,
    result,
  };
}
