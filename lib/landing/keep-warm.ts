import "server-only";
import { describeError } from "@/lib/api/errors/describe-error";
import { type AppConfig, getConfig } from "@/lib/config/config";
import { cachedBacktest } from "@/lib/headline/ingest/backtest/backtest-cache";
import { refreshEveryMs } from "@/lib/headline/ingest/warm/keep-warm-schedule";
import { defaultRule } from "./default-rule";
import { refreshFeatured } from "./featured";
import { readNewsProfile } from "@/lib/headline/ingest/news-profile";
import { inBackground } from "@/lib/shared/async/warm-queue";
import { buildLanding } from "./read";

async function renew(config: AppConfig): Promise<void> {
  const limit = config.headline.warmConcurrency;
  try {
    await inBackground(limit, () => cachedBacktest(defaultRule(config), config));
    // The chips' headline counts the landing's table shows: read again only when they expired.
    await inBackground(limit, () => readNewsProfile(config.defaultTokenMint, config));
    await refreshFeatured(config);
    await inBackground(limit, () => buildLanding(config));
  } catch (error) {
    console.error("keeping the landing warm failed:", describeError(error));
  }
}

/**
 * Live mode: reads the landing page, the default rule's backtest and the featured rule's grid now, and again before the
 * kept backtests expire, so the first page a visitor opens and the Headline Orders page of the featured rule never wait
 * on the providers. The grid is at most `LANDING_FEATURE_MAX_BACKTESTS` backtests, and a kept one costs no call. Off with
 * the warm-up.
 */
export function keepLandingWarm(config: AppConfig = getConfig()): void {
  if (config.demoMode || !config.headline.warmAtStart) return;
  void renew(config);
  setInterval(() => void renew(config), refreshEveryMs(config.headline.backtestCacheSeconds)).unref();
}
