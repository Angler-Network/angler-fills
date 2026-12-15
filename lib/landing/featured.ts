import { inBackground } from "@/lib/shared/async/warm-queue";
import "server-only";
import { describeError } from "@/lib/api/errors/describe-error";
import type { AppConfig } from "@/lib/config/config";
import { cachedBacktest } from "@/lib/headline/ingest/backtest/backtest-cache";
import { offeredTokens } from "@/lib/headline/ingest/news-profile";
import type { Rule } from "@/lib/headline/types";
import { defaultRule } from "./default-rule";
import { featureGrid, type RuleRun, selectFeatured } from "./featured-rule";

// On `globalThis`: the refresh runs in the start-up bundle (instrumentation.ts), the page in its own.
const store = globalThis as { landingFeaturedRule?: Rule };

/**
 * Live mode: backtests the landing's grid, one rule at a time through the backtest cache the Headline Orders page
 * reads, and keeps the rule to feature. At most `LANDING_FEATURE_MAX_BACKTESTS` rules; a warm rule costs no call. A rule
 * whose backtest fails is left out. Demo mode features the recorded default rule and runs nothing.
 */
export async function refreshFeatured(config: AppConfig): Promise<void> {
  if (config.demoMode) return;
  const { landing, headline } = config;
  const preferred = defaultRule(config);
  const { keyword, side, sizeUsd, maxCostBps } = preferred;
  const grid = featureGrid(
    await offeredTokens(config),
    {
      minImportance: landing.featureMinImportance,
      holdingMinutes: landing.featureHoldingMinutes,
      max: landing.featureMaxBacktests,
    },
    { side, keyword, sizeUsd, maxCostBps },
  );
  const runs: RuleRun[] = [];
  for (const rule of grid) {
    try {
      runs.push({ rule, response: await inBackground(headline.warmConcurrency, () => cachedBacktest(rule, config)) });
    } catch (error) {
      console.error("a backtest of the landing grid failed:", describeError(error));
    }
  }
  const featured = selectFeatured(runs, headline.minTrades, preferred);
  if (featured !== null) store.landingFeaturedRule = featured.rule;
}

/** The rule the landing shows: the last refresh's choice in live mode, else the default rule. */
export function featuredRule(config: AppConfig): Rule {
  return (!config.demoMode && store.landingFeaturedRule) || defaultRule(config);
}
