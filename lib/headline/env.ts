import { z } from "zod";
import { positiveInt, positiveIntMax, wholeNumber } from "@/lib/env-parsers";
import { ruleSchema } from "./rule";
import { IMPORTANCE_MAX, IMPORTANCE_MIN } from "./types";

/** Each page is one Pro call, and one anonymous backtest reads all of them. */
const MAX_HEADLINE_CANDLE_PAGES = 6;
/** Angler rate limits are not published: an armed tab never polls faster than every 10 seconds, whatever the env says. */
const MIN_HEADLINE_POLL_SECONDS = 10;
const MAX_HEADLINE_POLL_SECONDS = 3600;
const MAX_HEADLINE_POLL_LOOKBACK_MINUTES = 24 * 60;
const MAX_HEADLINE_CACHE_TOKENS = 2000;

export const headlineEnvShape = {
  HEADLINE_CANDLE_PAGES: positiveIntMax(MAX_HEADLINE_CANDLE_PAGES),
  HEADLINE_DEFAULT_MIN_IMPORTANCE: wholeNumber.min(IMPORTANCE_MIN).max(IMPORTANCE_MAX),
  HEADLINE_DEFAULT_SIZE_USD: ruleSchema.shape.sizeUsd,
  HEADLINE_DEFAULT_HOLDING_MINUTES: positiveInt,
  HEADLINE_DEFAULT_MAX_COST_BPS: ruleSchema.shape.maxCostBps,
  HEADLINE_POLL_SECONDS: wholeNumber.min(MIN_HEADLINE_POLL_SECONDS).max(MAX_HEADLINE_POLL_SECONDS),
  HEADLINE_POLL_LOOKBACK_MINUTES: positiveIntMax(MAX_HEADLINE_POLL_LOOKBACK_MINUTES),
  HEADLINE_CACHE_MAX_TOKENS: positiveIntMax(MAX_HEADLINE_CACHE_TOKENS),
  HEADLINE_MIN_COIN_CONFIDENCE: z.coerce.number().gt(0).max(1),
};

export type HeadlineSettings = {
  /** Pages of 1000 minute candles one backtest reads, newest first. The span they cover depends on how often the pool trades. */
  candlePages: number;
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
};

export function headlineSettings(e: z.output<z.ZodObject<typeof headlineEnvShape>>): HeadlineSettings {
  return {
    candlePages: e.HEADLINE_CANDLE_PAGES,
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
  };
}
