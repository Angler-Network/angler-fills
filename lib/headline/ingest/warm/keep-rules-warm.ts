import "server-only";
import { describeError } from "@/lib/api/errors/describe-error";
import { type AppConfig, getConfig } from "@/lib/config/config";
import { ruleQuery } from "@/lib/headline/schema/api";
import type { UtcHours } from "@/lib/headline/keep-warm-env";
import { inBackground } from "@/lib/shared/async/warm-queue";
import { refreshBacktest } from "../backtest/backtest-cache";
import { refreshGuardInputs } from "../guard-inputs";
import { inUtcHours, nextRefreshDelayMs, refreshEveryMs } from "./keep-warm-schedule";
import { offeredTokens, refreshChip } from "../news-profile";

type Refresh = { what: string; read: () => Promise<unknown> };

/** One refresh as background work, so a request never waits on it; one log line with how long the read itself took. */
async function run({ what, read }: Refresh, limit: number): Promise<void> {
  try {
    await inBackground(limit, async () => {
      const startedAt = Date.now();
      await read();
      console.info(`kept warm: ${what} in ${Date.now() - startedAt} ms`);
    });
  } catch (error) {
    console.error(`keeping ${what} warm failed:`, describeError(error));
  }
}

/** Runs the refreshes now when within the hours, then again every `everyMs` within them, counted from the end of the last. */
function keepRefreshing(refreshes: readonly Refresh[], everyMs: number, hours: UtcHours, limit: number): void {
  const tick = async () => {
    if (inUtcHours(new Date(), hours)) await Promise.all(refreshes.map((refresh) => run(refresh, limit)));
    setTimeout(() => void tick(), nextRefreshDelayMs(new Date(), everyMs, hours)).unref();
  };
  void tick();
}

/**
 * Live mode: keeps what the page of each `HEADLINE_KEEP_WARM_RULES` rule reads on the server warm within
 * `HEADLINE_KEEP_WARM_UTC_HOURS`: its backtest, the guard inputs its replay reads, and the headline counts of the rule form.
 * Each is read again at half its cache life and replaces the kept answer only once read, so the first load of the page
 * answers from memory. The Jupiter quotes of a replay are read live by design. Off with the warm-up.
 */
export async function keepRulesWarm(config: AppConfig = getConfig()): Promise<void> {
  const { keepWarmRules: rules, keepWarmUtcHours: hours, warmConcurrency: limit } = config.headline;
  if (config.demoMode || !config.headline.warmAtStart || rules.length === 0) return;
  const tokens = [...new Set(rules.map((rule) => rule.token))];
  const chips = [...new Set([...(await offeredTokens(config)), ...tokens])];
  const backtests = rules.map((rule) => ({
    what: `backtest of ${ruleQuery(rule)}`,
    read: () => refreshBacktest(rule, config),
  }));
  keepRefreshing(backtests, refreshEveryMs(config.headline.backtestCacheSeconds), hours, limit);
  const counts = chips.map((token) => ({
    what: `headline counts of ${token}`,
    read: () => refreshChip(token, config),
  }));
  keepRefreshing(counts, refreshEveryMs(config.headline.suggestedCacheSeconds), hours, limit);
  // A cache time of 0 keeps no guard inputs, so there is nothing to keep warm.
  if (config.coingecko.cacheSeconds === 0) return;
  const guards = tokens.map((token) => ({
    what: `guard inputs of ${token}`,
    read: () => refreshGuardInputs(token, config),
  }));
  keepRefreshing(guards, refreshEveryMs(config.coingecko.cacheSeconds), hours, limit);
}
