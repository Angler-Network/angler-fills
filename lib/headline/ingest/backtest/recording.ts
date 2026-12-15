import "server-only";
import { stockOfMint } from "@/lib/headline/stocks";
import { readRecordedManifest } from "@/lib/coingecko/recording/manifest";
import type { AppConfig } from "@/lib/config/config";
import type { Rule } from "@/lib/headline/types";

export type Recording = { asOf: Date; newsMinImportance: number; unavailable: string | undefined };

const NOT_RECORDED = "The demo has no recorded news for this token. Pick a recorded token, or use live mode.";

/** Demo mode only: the time the token's news was recorded at and the importance it was recorded for. Null when it was not recorded. */
async function recordingOf(token: string): Promise<{ asOf: Date; floor: number } | null> {
  const manifest = await readRecordedManifest();
  const recorded = manifest.headline.find(({ mint }) => mint === token);
  return recorded === undefined ? null : { asOf: new Date(recorded.recordedAt), floor: recorded.minImportance };
}

/**
 * Live: now, and Angler is asked for the rule's minimum. Demo mode: the time of the recording, because the time is part of
 * the requests that name the fixtures, and the importance the news was recorded for; a rule below it has no news.
 */
export async function recording(
  rule: Pick<Rule, "token" | "minImportance">,
  config: AppConfig,
  now: Date,
): Promise<Recording> {
  if (!config.demoMode) return { asOf: now, newsMinImportance: rule.minImportance, unavailable: undefined };
  const recorded = await recordingOf(rule.token);
  if (recorded === null) {
    return {
      asOf: new Date((await readRecordedManifest()).recordedAt),
      newsMinImportance: config.headline.defaults.minImportance,
      unavailable: NOT_RECORDED,
    };
  }
  const { floor } = recorded;
  return {
    asOf: recorded.asOf,
    newsMinImportance: floor,
    unavailable:
      rule.minImportance < floor
        ? `The demo recorded the news of importance ${floor} and above. Use a minimum of ${floor} or more, or live mode for a lower one.`
        : undefined,
  };
}

/**
 * The same for the profile of a token's news, which wants all of it: live asks for every importance, the demo for what
 * it recorded. A tokenized stock is read from `HEADLINE_STOCK_PROFILE_MIN_IMPORTANCE`: its news is Angler's text search
 * for the company, which at every importance does not answer within the upstream timeout for a large company.
 */
export async function profileRecording(token: string, config: AppConfig, now: Date): Promise<Recording> {
  if (!config.demoMode) {
    const stock = stockOfMint(config.headline.tokenizedStocks, token) !== undefined;
    return {
      asOf: now,
      newsMinImportance: stock ? config.headline.stockProfileMinImportance : 0,
      unavailable: undefined,
    };
  }
  const recorded = await recordingOf(token);
  return recorded === null
    ? { asOf: now, newsMinImportance: 0, unavailable: NOT_RECORDED }
    : { asOf: recorded.asOf, newsMinImportance: recorded.floor, unavailable: undefined };
}
