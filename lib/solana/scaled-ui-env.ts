import { nonNegativeInt, positiveInt, positiveIntMax } from "@/lib/config/env-parsers";

const MAX_PERCENT = 99;

export const scaledUiEnvShape = {
  SCALED_UI_ANCHOR_USDC: positiveInt,
  SCALED_UI_UNIT_TOLERANCE_PERCENT: positiveIntMax(MAX_PERCENT),
  SCALED_UI_CACHE_SECONDS: positiveInt,
  SCALED_UI_FAILURE_CACHE_SECONDS: nonNegativeInt,
};

/** How the unit of a Coingecko price of a Token-2022 scaled UI amount token is decided. */
export type ScaledUiSettings = {
  /** The size, in whole USDC, of the Jupiter quote whose price per raw token anchors the decision. */
  anchorUsdc: number;
  /** A Coingecko price is in a unit when it is within this many percent of the anchor, or of the anchor divided by the multiplier. */
  unitTolerancePercent: number;
  /** Seconds the multiplier and the anchor of a mint are kept. */
  cacheSeconds: number;
  /** Seconds a failed read (the mint or the quote) is kept, so a dead RPC or Jupiter does not slow every request. 0 keeps none. */
  failureCacheSeconds: number;
};

export function scaledUiSettings(e: {
  SCALED_UI_ANCHOR_USDC: number;
  SCALED_UI_UNIT_TOLERANCE_PERCENT: number;
  SCALED_UI_CACHE_SECONDS: number;
  SCALED_UI_FAILURE_CACHE_SECONDS: number;
}): ScaledUiSettings {
  return {
    anchorUsdc: e.SCALED_UI_ANCHOR_USDC,
    unitTolerancePercent: e.SCALED_UI_UNIT_TOLERANCE_PERCENT,
    cacheSeconds: e.SCALED_UI_CACHE_SECONDS,
    failureCacheSeconds: e.SCALED_UI_FAILURE_CACHE_SECONDS,
  };
}
