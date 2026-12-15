import "server-only";
import { type AppConfig, getConfig } from "@/lib/config/config";
import { backtestUrl, type BacktestResponse } from "@/lib/headline/schema/api";
import { lockRule } from "@/lib/headline/rule-lock/lock-rule";
import type { Rule } from "@/lib/headline/types";
import { MS_PER_SECOND } from "@/lib/shared/time";
import { TtlCache } from "@/lib/shared/async/ttl-cache";
import { buildBacktest } from "./build-backtest";

// On `globalThis`: the start-up warm-up (instrumentation.ts) runs in its own bundle, with its own copy of this module.
const store = globalThis as { headlineBacktestCache?: TtlCache<BacktestResponse> };

/** Locks the rule first and then builds its result, so the memo is older than every read of the result. */
async function lockedBacktest(rule: Rule, config: AppConfig = getConfig()): Promise<BacktestResponse> {
  const lock = await lockRule(rule, config);
  return { ...(await buildBacktest(rule, config)), lock };
}

/**
 * The backtest of a rule with its lock, kept for `HEADLINE_BACKTEST_CACHE_SECONDS`: a token with many headlines reads up to
 * `HEADLINE_MAX_COINGECKO_CALLS` candle windows, which takes seconds. The answer keeps the read times of when it was
 * built, so the page says how old it is. A failure is not kept.
 */
export function cachedBacktest(rule: Rule, config: AppConfig = getConfig()): Promise<BacktestResponse> {
  return keptBacktests(config).get(backtestUrl(rule), () => lockedBacktest(rule, config));
}

/** Builds the rule's backtest again while the kept one is still served, and keeps the new one in its place. */
export function refreshBacktest(rule: Rule, config: AppConfig = getConfig()): Promise<BacktestResponse> {
  return keptBacktests(config).refresh(backtestUrl(rule), () => lockedBacktest(rule, config));
}

function keptBacktests(config: AppConfig): TtlCache<BacktestResponse> {
  const { backtestCacheSeconds, backtestCacheEntries } = config.headline;
  return (store.headlineBacktestCache ??= new TtlCache(backtestCacheSeconds * MS_PER_SECOND, 0, backtestCacheEntries));
}

/** The kept backtest of a rule, without reading one: a page that must not spend upstream calls shows only what is kept. */
export function peekBacktest(rule: Rule): Promise<BacktestResponse> | undefined {
  return store.headlineBacktestCache?.peek(backtestUrl(rule));
}
