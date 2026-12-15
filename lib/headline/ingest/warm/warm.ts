import "server-only";
import { describeError } from "@/lib/api/errors/describe-error";
import { type AppConfig, getConfig } from "@/lib/config/config";
import type { Rule } from "@/lib/headline/types";
import { inBackground } from "@/lib/shared/async/warm-queue";
import { cachedBacktest } from "../backtest/backtest-cache";
import { offeredTokens, readNewsProfile } from "../news-profile";

/**
 * Live mode, once at start: reads the headline counts of the chips and the default rule's backtest of each chip, one
 * token at a time in the background queue, so the first visitor's click answers from memory. Demo mode has nothing to warm: it reads files.
 * `HEADLINE_WARM_AT_START=false` turns it off, for a server that must make no outside call (the e2e servers).
 */
export async function warmHeadlineCaches(config: AppConfig = getConfig()): Promise<void> {
  if (config.demoMode || !config.headline.warmAtStart) return;
  const { defaults, warmConcurrency } = config.headline;
  const tokens = await offeredTokens(config);
  const [first] = tokens;
  // One profile read counts the headlines of every chip.
  if (first !== undefined) {
    await inBackground(warmConcurrency, () => readNewsProfile(first, config)).catch(() => undefined);
  }
  for (const token of tokens) {
    const rule: Rule = { token, side: "buy", keyword: "", ...defaults };
    try {
      await inBackground(warmConcurrency, () => cachedBacktest(rule, config));
    } catch (error) {
      console.error("warm-up of a chip failed:", describeError(error));
    }
  }
  console.info(`warmed the backtest of ${tokens.length} chips`);
}
