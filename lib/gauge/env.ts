import type { z } from "zod";
import { MAX_WINDOW_GAP_MINUTES, OHLCV_MAX_LIMIT } from "@/lib/coingecko/ohlcv";
import { decimalAbove } from "@/lib/decimal-above";
import { nonNegativeInt, positiveInt, positiveIntMax } from "@/lib/env-parsers";

/** The gauge's candle window is the horizon plus the gap plus two candles, and one OHLCV call returns at most OHLCV_MAX_LIMIT. */
const MAX_GAUGE_HORIZON_MINUTES = OHLCV_MAX_LIMIT - MAX_WINDOW_GAP_MINUTES - 2;
const MAX_GAUGE_TOKENS = 20;
const MAX_GAUGE_CANDLE_CALLS = 200;
const MAX_GAUGE_ITEMS_PER_TOKEN = 200;
const MAX_GAUGE_CACHE_ENTRIES = 2000;
const MAX_GAUGE_UNCACHED_PER_HOUR = 10_000;
const MAX_GAUGE_CANDLE_REACH_DAYS = 365;
const MAX_PERCENT = 100;

export const gaugeEnvShape = {
  GAUGE_HORIZON_MINUTES: positiveIntMax(MAX_GAUGE_HORIZON_MINUTES),
  GAUGE_MIN_MOVE_BPS: decimalAbove(0, "a decimal above 0"),
  GAUGE_IMPORTANCE_BAND: nonNegativeInt.max(MAX_PERCENT),
  GAUGE_LIQUIDITY_BAND: decimalAbove(1, "a decimal ratio above 1"),
  GAUGE_MAX_TOKENS: positiveIntMax(MAX_GAUGE_TOKENS),
  GAUGE_MIN_SAMPLE: positiveInt,
  GAUGE_CACHE_MINUTES: positiveInt,
  GAUGE_MAX_CANDLE_CALLS: positiveIntMax(MAX_GAUGE_CANDLE_CALLS),
  GAUGE_MAX_ITEMS_PER_TOKEN: positiveIntMax(MAX_GAUGE_ITEMS_PER_TOKEN),
  GAUGE_LOOKBACK_DAYS: positiveInt,
  GAUGE_CANDLE_REACH_DAYS: positiveIntMax(MAX_GAUGE_CANDLE_REACH_DAYS),
  GAUGE_DEMO_AGE_MINUTES: nonNegativeInt,
  GAUGE_FAILURE_CACHE_SECONDS: nonNegativeInt,
  GAUGE_CACHE_MAX_ENTRIES: positiveIntMax(MAX_GAUGE_CACHE_ENTRIES),
  GAUGE_MAX_UNCACHED_PER_HOUR: positiveIntMax(MAX_GAUGE_UNCACHED_PER_HOUR),
};

/** The "Am I late?" gauge on the swap card. */
export type GaugeSettings = {
  /** The move of a past news item is its price change from publication to this many minutes later. */
  horizonMinutes: number;
  /** Decimal string. A past item that moved less than this many bps over the horizon has no move to be late for. */
  minMoveBps: string;
  /** A past item counts when its importance is within this many points of the newest item's. */
  importanceBand: number;
  /** Decimal ratio above 1. A token counts when its pool liquidity is within a factor of this of the card token's. */
  liquidityBand: string;
  /** Tokens one sample reads, the card token included. */
  maxTokens: number;
  /** Below this many past items the gauge says "not enough data". */
  minSample: number;
  /** How long a sample is kept. Coingecko terms: minutes, not days. */
  cacheMinutes: number;
  /** Minute-candle calls one sample may make. Items beyond it are not read. */
  maxCandleCalls: number;
  maxItemsPerToken: number;
  /** Days of news one sample reads. */
  lookbackDays: number;
  /** How far back Coingecko's minute candles reach. Live check, 8 December 2026: 3 candles at 60 days, none at 75. */
  candleReachDays: number;
  /** The recorder sets the demo's gauge time this many minutes after the ingest of the newest news of a demo token. */
  demoAgeMinutes: number;
  /** How long a failed read is kept, so a rate limit is not answered by a new burst of calls. */
  failureCacheSeconds: number;
  /** Reads kept in memory at most. */
  cacheMaxEntries: number;
  /** Uncached reads (token or sample) all clients together may start in one hour. Over it the gauge is busy and makes no upstream call. Cached answers are not counted. */
  maxUncachedPerHour: number;
};

export function gaugeSettings(e: z.output<z.ZodObject<typeof gaugeEnvShape>>): GaugeSettings {
  return {
    horizonMinutes: e.GAUGE_HORIZON_MINUTES,
    minMoveBps: e.GAUGE_MIN_MOVE_BPS,
    importanceBand: e.GAUGE_IMPORTANCE_BAND,
    liquidityBand: e.GAUGE_LIQUIDITY_BAND,
    maxTokens: e.GAUGE_MAX_TOKENS,
    minSample: e.GAUGE_MIN_SAMPLE,
    cacheMinutes: e.GAUGE_CACHE_MINUTES,
    maxCandleCalls: e.GAUGE_MAX_CANDLE_CALLS,
    maxItemsPerToken: e.GAUGE_MAX_ITEMS_PER_TOKEN,
    lookbackDays: e.GAUGE_LOOKBACK_DAYS,
    candleReachDays: e.GAUGE_CANDLE_REACH_DAYS,
    demoAgeMinutes: e.GAUGE_DEMO_AGE_MINUTES,
    failureCacheSeconds: e.GAUGE_FAILURE_CACHE_SECONDS,
    cacheMaxEntries: e.GAUGE_CACHE_MAX_ENTRIES,
    maxUncachedPerHour: e.GAUGE_MAX_UNCACHED_PER_HOUR,
  };
}
