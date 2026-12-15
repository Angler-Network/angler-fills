import { z } from "zod";
import { addressList } from "@/lib/config/address-list";
import { booleanFromEnv, positiveInt, positiveIntMax, wholeNumber, wholeNumberList } from "@/lib/config/env-parsers";
import { ruleQueryList, type UtcHours, utcHoursSchema } from "./keep-warm-env";
import { ruleSchema } from "./schema/rule";
import { type TokenizedStock, tokenizedStocksSchema } from "./stocks";
import { HOLDING_MINUTES_MAX, IMPORTANCE_MAX, IMPORTANCE_MIN, type Rule } from "./types";
import { HOURS_PER_DAY, SECONDS_PER_HOUR } from "@/lib/shared/time";

const MAX_HEADLINE_NEWS_DAYS = 365;
/** Each page is one Angler call of up to 200 items. */
const MAX_HEADLINE_NEWS_PAGES = 30;
/** Each window is one Pro call, and one anonymous backtest reads up to this many. */
const MAX_HEADLINE_COINGECKO_CALLS = 300;
const MAX_HEADLINE_CANDLE_CONCURRENCY = 20;
const MAX_WARM_CONCURRENCY = 4;
const MAX_WARM_DELAY_SECONDS = 600;
const MAX_HEADLINE_CHART_MARGIN_MINUTES = 120;
const MAX_HEADLINE_TRADE_CHARTS = 200;
const MAX_HEADLINE_TABLE_ROWS = 1000;
/** Angler rate limits are not published: an armed tab never polls faster than every 10 seconds, whatever the env says. */
const MIN_HEADLINE_POLL_SECONDS = 10;
const MAX_HEADLINE_POLL_SECONDS = 3600;
const MAX_HEADLINE_POLL_LOOKBACK_MINUTES = 24 * 60;
const MAX_HEADLINE_CACHE_TOKENS = 2000;
const MAX_HEADLINE_SUGGESTED_TOKENS = 20;
const MAX_HEADLINE_SLOW_CACHE_SECONDS = 24 * 3600;
const MAX_HEADLINE_CHIP_WAIT_MS = 60_000;
const MAX_HEADLINE_BACKTEST_CACHE_ENTRIES = 500;
const MAX_RECEIVED_WITHIN_SECONDS = HOURS_PER_DAY * SECONDS_PER_HOUR;

export const headlineEnvShape = {
  HEADLINE_NEWS_DAYS: positiveIntMax(MAX_HEADLINE_NEWS_DAYS),
  HEADLINE_NEWS_MAX_PAGES: positiveIntMax(MAX_HEADLINE_NEWS_PAGES),
  HEADLINE_MAX_COINGECKO_CALLS: positiveIntMax(MAX_HEADLINE_COINGECKO_CALLS),
  HEADLINE_CANDLE_CONCURRENCY: positiveIntMax(MAX_HEADLINE_CANDLE_CONCURRENCY),
  HEADLINE_CHART_MARGIN_MINUTES: wholeNumber.min(0).max(MAX_HEADLINE_CHART_MARGIN_MINUTES),
  HEADLINE_MIN_TRADES: positiveInt,
  HEADLINE_RECORD_MAX_WINDOWS: positiveIntMax(MAX_HEADLINE_COINGECKO_CALLS),
  HEADLINE_STUDY_HORIZONS_MINUTES: wholeNumberList(HOLDING_MINUTES_MAX),
  HEADLINE_STUDY_IMPORTANCE_BUCKETS: wholeNumberList(IMPORTANCE_MAX),
  HEADLINE_STUDY_PATH_STEP_MINUTES: positiveIntMax(HOLDING_MINUTES_MAX),
  HEADLINE_LATE_ENTRY_MINUTES: positiveIntMax(HOLDING_MINUTES_MAX),
  HEADLINE_RECEIVED_WITHIN_SECONDS: wholeNumberList(MAX_RECEIVED_WITHIN_SECONDS),
  HEADLINE_MAX_TRADE_CHARTS: positiveIntMax(MAX_HEADLINE_TRADE_CHARTS),
  HEADLINE_TABLE_MAX_ROWS: positiveIntMax(MAX_HEADLINE_TABLE_ROWS),
  HEADLINE_DEFAULT_MIN_IMPORTANCE: wholeNumber.min(IMPORTANCE_MIN).max(IMPORTANCE_MAX),
  HEADLINE_DEFAULT_SIZE_USD: ruleSchema.shape.sizeUsd,
  HEADLINE_DEFAULT_HOLDING_MINUTES: positiveInt,
  HEADLINE_DEFAULT_MAX_COST_BPS: ruleSchema.shape.maxCostBps,
  HEADLINE_POLL_SECONDS: wholeNumber.min(MIN_HEADLINE_POLL_SECONDS).max(MAX_HEADLINE_POLL_SECONDS),
  HEADLINE_POLL_LOOKBACK_MINUTES: positiveIntMax(MAX_HEADLINE_POLL_LOOKBACK_MINUTES),
  HEADLINE_CACHE_MAX_TOKENS: positiveIntMax(MAX_HEADLINE_CACHE_TOKENS),
  HEADLINE_MIN_COIN_CONFIDENCE: z.coerce.number().gt(0).max(1),
  HEADLINE_MIN_EQUITY_CONFIDENCE: z.coerce.number().gt(0).max(1),
  TOKENIZED_STOCKS: tokenizedStocksSchema,
  HEADLINE_SUGGESTED_TOKENS: addressList.pipe(z.array(z.string()).max(MAX_HEADLINE_SUGGESTED_TOKENS)),
  HEADLINE_SUGGESTED_CACHE_SECONDS: positiveIntMax(MAX_HEADLINE_SLOW_CACHE_SECONDS),
  HEADLINE_BACKTEST_CACHE_SECONDS: positiveIntMax(MAX_HEADLINE_SLOW_CACHE_SECONDS),
  HEADLINE_BACKTEST_CACHE_ENTRIES: positiveIntMax(MAX_HEADLINE_BACKTEST_CACHE_ENTRIES),
  HEADLINE_WARM_AT_START: booleanFromEnv,
  HEADLINE_WARM_CONCURRENCY: positiveIntMax(MAX_WARM_CONCURRENCY),
  HEADLINE_WARM_DELAY_SECONDS: wholeNumber.max(MAX_WARM_DELAY_SECONDS),
  HEADLINE_KEEP_WARM_RULES: ruleQueryList,
  HEADLINE_KEEP_WARM_UTC_HOURS: utcHoursSchema,
  HEADLINE_SUGGESTED_RETRY_SECONDS: positiveIntMax(MAX_HEADLINE_SLOW_CACHE_SECONDS),
  HEADLINE_CHIP_CONCURRENCY: positiveIntMax(MAX_HEADLINE_CANDLE_CONCURRENCY),
  HEADLINE_CHIP_WAIT_MS: positiveIntMax(MAX_HEADLINE_CHIP_WAIT_MS),
  HEADLINE_STOCK_PROFILE_MIN_IMPORTANCE: wholeNumber.min(IMPORTANCE_MIN).max(IMPORTANCE_MAX),
};

export type HeadlineSettings = {
  /** Days of news a backtest reads, back from now. */
  newsDays: number;
  /** Pages of 200 news items a backtest reads at most. A token with more news than that is cut, and the page says from when. */
  newsMaxPages: number;
  /** Minute-candle calls (one window each) one backtest may make. Headlines whose window does not fit are not run, newest kept. */
  maxCoingeckoCalls: number;
  /** Candle windows read at the same time. */
  candleConcurrency: number;
  /** Minutes of candles read before a headline and after the last exit, so a trade can be drawn with its surroundings. */
  chartMarginMinutes: number;
  /** Candle windows the recorder reads for one token. A token with more headlines is recorded at a higher importance, so the recording stays small. */
  recordMaxWindows: number;
  /** Minutes after the entry at which the event study measures the move, ascending. */
  studyHorizonsMinutes: readonly number[];
  /** Importance at which the event study starts a new bucket (the rule's minimum starts the first one). */
  studyImportanceBuckets: readonly number[];
  /** Minutes between the points of the average path. */
  studyPathStepMinutes: number;
  /** Minutes the "entry later" check moves every priced trade's entry, with the exit kept. */
  lateEntryMinutes: number;
  /** Seconds from publication to Angler's ingest by which the "Received within" card keeps the rule's headlines, ascending. */
  receivedWithinSeconds: readonly number[];
  /** Trades whose candles and timeline are sent to the page for an open row, the newest first. */
  maxTradeCharts: number;
  /** Trade rows the page renders before the reader asks for all of them. Totals, the funnel and the sort count every trade. */
  tableMaxRows: number;
  /** Under this many taken trades the page shows no PnL or hit rate: a figure on so few trades is an anecdote. */
  minTrades: number;
  /** What the rule form starts with. */
  defaults: { minImportance: number; sizeUsd: string; holdingMinutes: number; maxCostBps: string };
  /** Seconds between two polls of an armed rule, counted from the end of the last one. */
  pollSeconds: number;
  /**
   * Angler's `from` filters on `published_at`, and a news item is ingested after it is published. A poll asks from this far
   * before its cursor, so an item published before the cursor and ingested after it is still read.
   */
  pollLookbackMinutes: number;
  /** Tokens whose pool, coin and guard inputs the arm routes keep in memory, for `COINGECKO_CACHE_SECONDS`. The token is the caller's. */
  cacheMaxTokens: number;
  /**
   * An article counts for a token only when Angler scored its coin entity at this or more (0 to 1). Angler gives no
   * Coingecko id, only a ticker, and scores a plain name or ticker hit a flat 0.9: a railway stock or a horoscope named
   * Jupiter gets that. A number, not text: the page states it.
   */
  minCoinConfidence: number;
  /** The same for the `equity` entity of a tokenized stock's company: an article counts for the stock at this score or more (0 to 1). */
  minEquityConfidence: number;
  /** The tokenized stocks whose news is read through the company's equity entity. */
  tokenizedStocks: readonly TokenizedStock[];
  /** The crypto tokens the rule form offers as chips in live mode, with the tokenized stocks. */
  suggestedTokens: readonly string[];
  /** Seconds the headline counts of the chips are kept: they cover the whole window and move slowly. */
  suggestedCacheSeconds: number;
  /** Seconds a backtest result is kept and served again for the same rule, with its own read times. */
  backtestCacheSeconds: number;
  /** Backtest results kept at most; the oldest goes first. */
  backtestCacheEntries: number;
  /** Live mode: build the default backtest of every chip when the server starts. */
  warmAtStart: boolean;
  /** Background warm-up reads that run at the same time, over the whole server. */
  warmConcurrency: number;
  /** Seconds after the start before the warm-up begins, so the first visits have the server to themselves. */
  warmDelaySeconds: number;
  /** Live mode: rules whose backtest, and the guard inputs of whose token, are read again before they expire, within `keepWarmUtcHours`. */
  keepWarmRules: readonly Rule[];
  /** The UTC hours in which `keepWarmRules` are kept warm. Outside them nothing is read for them. */
  keepWarmUtcHours: UtcHours;
  /** Seconds a chip whose count could not be read waits before it is read again. */
  suggestedRetrySeconds: number;
  /** Chips whose counts are read at the same time. */
  chipConcurrency: number;
  /** How long a page load waits for the chip counts not read yet; the reads go on after it, for the next load. */
  chipWaitMs: number;
  /** The lowest importance the news profile of a tokenized stock counts (live). */
  stockProfileMinImportance: number;
};

export function headlineSettings(e: z.output<z.ZodObject<typeof headlineEnvShape>>): HeadlineSettings {
  return {
    newsDays: e.HEADLINE_NEWS_DAYS,
    newsMaxPages: e.HEADLINE_NEWS_MAX_PAGES,
    maxCoingeckoCalls: e.HEADLINE_MAX_COINGECKO_CALLS,
    candleConcurrency: e.HEADLINE_CANDLE_CONCURRENCY,
    chartMarginMinutes: e.HEADLINE_CHART_MARGIN_MINUTES,
    minTrades: e.HEADLINE_MIN_TRADES,
    recordMaxWindows: e.HEADLINE_RECORD_MAX_WINDOWS,
    studyHorizonsMinutes: e.HEADLINE_STUDY_HORIZONS_MINUTES,
    studyImportanceBuckets: e.HEADLINE_STUDY_IMPORTANCE_BUCKETS,
    studyPathStepMinutes: e.HEADLINE_STUDY_PATH_STEP_MINUTES,
    lateEntryMinutes: e.HEADLINE_LATE_ENTRY_MINUTES,
    receivedWithinSeconds: e.HEADLINE_RECEIVED_WITHIN_SECONDS,
    maxTradeCharts: e.HEADLINE_MAX_TRADE_CHARTS,
    tableMaxRows: e.HEADLINE_TABLE_MAX_ROWS,
    defaults: {
      minImportance: e.HEADLINE_DEFAULT_MIN_IMPORTANCE,
      sizeUsd: e.HEADLINE_DEFAULT_SIZE_USD,
      holdingMinutes: e.HEADLINE_DEFAULT_HOLDING_MINUTES,
      maxCostBps: e.HEADLINE_DEFAULT_MAX_COST_BPS,
    },
    pollSeconds: e.HEADLINE_POLL_SECONDS,
    pollLookbackMinutes: e.HEADLINE_POLL_LOOKBACK_MINUTES,
    cacheMaxTokens: e.HEADLINE_CACHE_MAX_TOKENS,
    minCoinConfidence: e.HEADLINE_MIN_COIN_CONFIDENCE,
    minEquityConfidence: e.HEADLINE_MIN_EQUITY_CONFIDENCE,
    tokenizedStocks: e.TOKENIZED_STOCKS,
    suggestedTokens: e.HEADLINE_SUGGESTED_TOKENS,
    suggestedCacheSeconds: e.HEADLINE_SUGGESTED_CACHE_SECONDS,
    backtestCacheSeconds: e.HEADLINE_BACKTEST_CACHE_SECONDS,
    backtestCacheEntries: e.HEADLINE_BACKTEST_CACHE_ENTRIES,
    warmAtStart: e.HEADLINE_WARM_AT_START,
    warmConcurrency: e.HEADLINE_WARM_CONCURRENCY,
    warmDelaySeconds: e.HEADLINE_WARM_DELAY_SECONDS,
    keepWarmRules: e.HEADLINE_KEEP_WARM_RULES,
    keepWarmUtcHours: e.HEADLINE_KEEP_WARM_UTC_HOURS,
    suggestedRetrySeconds: e.HEADLINE_SUGGESTED_RETRY_SECONDS,
    chipConcurrency: e.HEADLINE_CHIP_CONCURRENCY,
    chipWaitMs: e.HEADLINE_CHIP_WAIT_MS,
    stockProfileMinImportance: e.HEADLINE_STOCK_PROFILE_MIN_IMPORTANCE,
  };
}
