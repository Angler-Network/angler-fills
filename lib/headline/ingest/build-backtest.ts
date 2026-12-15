import { headlineFields } from "@/lib/angler/article";
import "server-only";
import { anglerProvenance } from "@/lib/angler/provenance";
import { coingeckoGet } from "@/lib/coingecko/client";
import { coingeckoProvenance } from "@/lib/coingecko/provenance";
import { tokenPoolsRequest } from "@/lib/coingecko/token-pools";
import { type AppConfig, getConfig } from "@/lib/config/config";
import type { Provenance } from "@/lib/shared/provenance";
import { readScaledPricing } from "@/lib/spot/scaled-pricing";
import { MS_PER_SECOND } from "@/lib/shared/time";
import type { BacktestResponse, BuiltBacktest } from "@/lib/headline/api";
import { runBacktest } from "@/lib/headline/backtest";
import { estimateTradeCost } from "@/lib/headline/cost";
import { highestImportance, suggestMinImportance } from "@/lib/headline/suggest";
import type { BacktestInput, Rule } from "@/lib/headline/types";
import { HeadlineDataError } from "./data-error";
import { toNewsInput } from "./news-input";
import { articlesById, splitByCandleSpan } from "./news-span";
import { readBacktest } from "./read-backtest";
import { highestImportanceAvailable } from "./read-news";
import { demoStockUnrecorded } from "./stock-demo";
import { readTokenCoin, type TokenRead } from "./read-market";
import { backtestCandles } from "./scaled-candles";
import { timedGet } from "./timed-get";
import { studyViews } from "./study-views";
import { receivedWithin } from "@/lib/headline/study/received-within";
import { backtestTimelines, timelineSummary } from "@/lib/headline/timeline/backtest-timelines";
import { leaveOnePublisherOut } from "@/lib/headline/study/by-publisher";
import { recording } from "./recording";
import { quoteCheckOf, readQuoteLeg } from "./read-quote-check";
import { quotedSharesOf } from "@/lib/headline/quote-check";
import { validateInput } from "@/lib/headline/validate";
import { backtestWindow, type HeadlineWindow } from "./window";

const POOL_SOURCE = {
  source: "token pools",
  endpoint: "/onchain/networks/{network}/tokens/{token}/pools",
};

const BACKTEST_SOURCE = {
  source: "token pools + pool OHLCV",
  endpoint: "/onchain/networks/{network}/tokens/{token}/pools, /pools/{pool}/ohlcv/minute",
};

/** Each swap's share from today's quotes; none without a quote, and the pool model prices the trades then. */
function quotedCost(check: BacktestResponse["quoteCheck"]): {
  quotedImpact: string | null;
  quotedExitImpact: string | null;
} {
  if (check.quote.status !== "read") return { quotedImpact: null, quotedExitImpact: null };
  const { entry, exit } = quotedSharesOf(check.quote);
  return { quotedImpact: entry, quotedExitImpact: exit };
}

/** How the pool the cost is estimated on was chosen, in words, for the answer and the page. */
function costPoolMethod(chosenAs: "deepest" | "main", symbol: string, maxRatio: string): string {
  return chosenAs === "deepest"
    ? `The pool with the most reserve_in_usd among the pools where ${symbol} is the base side, the liquidity is at most ${maxRatio} times the 24 hour volume and the other side is a listed coin. A router reaches this pool at least; the busiest pool, which gives the candles, can be a small one.`
    : `No pool of ${symbol} is the base side with credible liquidity and a listed coin on the other side, so the main pool is used.`;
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
): Promise<BuiltBacktest> {
  const { asOf, newsMinImportance, unavailable } = await recording(rule, config, now);
  await demoStockUnrecorded(rule.token, config);
  const window = backtestWindow(asOf, config.headline.newsDays);
  // The mint read does not wait for the Coingecko reads; it never rejects.
  const pricingRead = readScaledPricing(rule.token, config);
  const read = timedGet(
    (request, schema) => coingeckoGet(request, schema, config),
    tokenPoolsRequest(config.coingecko.network, { tokenAddress: rule.token }).path,
  );
  const found = await readTokenCoin(rule.token, config, read.get);
  if (found === null) throw new HeadlineDataError("no_pool", "Coingecko lists no pool for this token.");
  const { pool, poolNotice, token, coin, costPool, costPoolIs } = found;
  if (costPool.reserveInUsd === null) {
    throw new HeadlineDataError(
      "no_liquidity",
      "Coingecko gives no liquidity for this token's pool, so the cost cannot be estimated.",
    );
  }
  // Runs beside the news and candle reads; it never rejects.
  const quoteLeg = readQuoteLeg({
    rule,
    pool,
    token,
    pricing: pricingRead,
    poolsReadAt: read.times().pools,
    config,
    now,
  });
  // The backtest is recorded on its own (`--headline-only`), later than the rest of the fixtures, so demo mode reports its time.
  const recordedAtAsOf = (provenance: Provenance): Provenance =>
    config.demoMode ? { ...provenance, readAt: asOf.toISOString() } : provenance;
  const { news, candles, sol } = await readBacktest(found, config, {
    window,
    newsMinImportance,
    keyword: rule.keyword,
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

  const costInput = { address: costPool.address, liquidityUsd: costPool.reserveInUsd };
  const leg = await quoteLeg;
  // Each swap pays the fee its quote's swap would pay, priority included; the configured base fee without a quote.
  const networkFeeLamports = leg.status === "read" ? leg.networkFee.lamports : config.networkFeeEstimateLamports;
  const fee = { networkFeeLamports, solPriceUsd: sol?.priceUsd ?? null };
  // The pool model's estimate is what the quote is checked against; the trades pay the quote's cost when there is one.
  const modelEstimate = estimateTradeCost(rule, costInput, { ...fee, quotedImpact: null });
  const quoteCheck = quoteCheckOf(
    validateInput(rule, costInput, { ...fee, quotedImpact: null }),
    leg,
    modelEstimate,
    fee,
    config.quoteRepeatBps,
  );
  const engineInput: BacktestInput = {
    rule,
    news: inside.map(toNewsInput),
    pool: costInput,
    candles: scaled.candles,
    cost: { ...fee, ...quotedCost(quoteCheck) },
    maxGapMinutes: config.marketPriceMaxGapMinutes,
    edgeMinSample: config.headline.minTrades,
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
  const views = studyViews(engineInput, result, config);
  const timelines = backtestTimelines({
    trades: result.trades,
    articles,
    candles: scaled.candles,
    side: rule.side,
    maxGapMinutes: config.marketPriceMaxGapMinutes,
  });
  return {
    provenance: await recordedAtAsOf(await coingeckoProvenance(config, BACKTEST_SOURCE, asOf, readTimes.oldest)),
    poolProvenance: await recordedAtAsOf(await coingeckoProvenance(config, POOL_SOURCE, asOf, readTimes.pools)),
    newsProvenance: anglerProvenance(config, asOf),
    token: {
      address: token.address,
      symbol: token.symbol,
      coinName: coin?.name ?? null,
      stock: token.stock ? { ticker: token.stock.ticker, company: token.stock.company } : null,
    },
    pool: {
      address: pool.address,
      name: pool.name,
      dex: pool.dex?.name ?? null,
      notice: poolNotice ?? null,
      transactionsH24: pool.transactionsH24,
      ...(scaled.scaledUi && { scaledUi: scaled.scaledUi }),
    },
    costPool: {
      address: costPool.address,
      name: costPool.name,
      dex: costPool.dex?.name ?? null,
      reserveInUsd: costInput.liquidityUsd,
      chosenAs: costPoolIs,
      method: costPoolMethod(costPoolIs, token.symbol, config.spot.maxLiquidityToVolume),
    },
    news: {
      from: window.from.toISOString(),
      to: window.to.toISOString(),
      coveredFrom: news.coveredFrom,
      truncated: news.truncated,
      fetched: news.fetched,
      named: news.named,
      keywordExcluded: news.keywordExcluded,
      minCoinConfidence: token.stock ? config.headline.minEquityConfidence : config.headline.minCoinConfidence,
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
    networkFeeLamports,
    minTrades: config.headline.minTrades,
    suggestion,
    ...views,
    receivedWithin: receivedWithin(result.trades, articles, config.headline.receivedWithinSeconds),
    articles,
    byPublisher: leaveOnePublisherOut(result.trades, articles),
    // A row shows its timeline only once it is opened: sent for the trades that get a chart, summed over every trade.
    timelines: Object.fromEntries(Object.entries(timelines).filter(([newsId]) => newsId in views.tradeCharts)),
    timelineSummary: timelineSummary(timelines),
    result,
    quoteCheck,
  };
}
