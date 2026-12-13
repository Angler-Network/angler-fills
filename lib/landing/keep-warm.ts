import "server-only";
import { describeError } from "@/lib/api/describe-error";
import { type AppConfig, getConfig } from "@/lib/config";
import { cachedBacktest } from "@/lib/headline/ingest/backtest-cache";
import { MS_PER_SECOND } from "@/lib/time";
import { defaultRule, readLanding } from "./read";

/** Twice in each life of a kept backtest, so the default rule's answer is renewed before it expires. */
const RENEWALS_PER_LIFE = 2;

async function renew(config: AppConfig): Promise<void> {
  try {
    await cachedBacktest(defaultRule(config), config);
    await readLanding(config);
  } catch (error) {
    console.error("keeping the landing warm failed:", describeError(error));
  }
}

/**
 * Live mode: reads the landing page and the default rule's backtest now, and again before the kept backtest expires, so
 * the first page a visitor opens and the Headline Orders page of the default token never wait on the providers. One
 * backtest of one token each time: the chips are warmed once, at start (`warmHeadlineCaches`). Off with the warm-up.
 */
export function keepLandingWarm(config: AppConfig = getConfig()): void {
  if (config.demoMode || !config.headline.warmAtStart) return;
  void renew(config);
  const everyMs = (config.headline.backtestCacheSeconds * MS_PER_SECOND) / RENEWALS_PER_LIFE;
  setInterval(() => void renew(config), everyMs).unref();
}
