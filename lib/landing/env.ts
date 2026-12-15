import type { z } from "zod";
import { positiveIntMax, wholeNumberList } from "@/lib/config/env-parsers";
import { HOLDING_MINUTES_MAX, IMPORTANCE_MAX } from "@/lib/headline/types";

/** A cold backtest spends up to `HEADLINE_MAX_COINGECKO_CALLS` calls on a shared key: the grid stays small. */
const MAX_LANDING_FEATURE_BACKTESTS = 30;

export const landingEnvShape = {
  LANDING_FEATURE_MIN_IMPORTANCE: wholeNumberList(IMPORTANCE_MAX),
  LANDING_FEATURE_HOLDING_MINUTES: wholeNumberList(HOLDING_MINUTES_MAX),
  LANDING_FEATURE_MAX_BACKTESTS: positiveIntMax(MAX_LANDING_FEATURE_BACKTESTS),
};

export type LandingSettings = {
  /** The minimum importances the featured rule is chosen among. */
  featureMinImportance: readonly number[];
  /** The holding times, in minutes, the featured rule is chosen among. */
  featureHoldingMinutes: readonly number[];
  /** Backtests one refresh of the featured rule runs at most, offered tokens first, crypto before stocks. */
  featureMaxBacktests: number;
};

export function landingSettings(e: z.output<z.ZodObject<typeof landingEnvShape>>): LandingSettings {
  return {
    featureMinImportance: e.LANDING_FEATURE_MIN_IMPORTANCE,
    featureHoldingMinutes: e.LANDING_FEATURE_HOLDING_MINUTES,
    featureMaxBacktests: e.LANDING_FEATURE_MAX_BACKTESTS,
  };
}
