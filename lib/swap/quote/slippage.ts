/** Max slippage is Auto (null) or a fixed tolerance in basis points. Auto is Jupiter's own default for the quote. */

export const SLIPPAGE_PRESETS_BPS: readonly number[] = [50, 100, 300];
export const MIN_SLIPPAGE_BPS = 1;
/** 50%: a wider tolerance is a mistake, not a setting. */
export const MAX_SLIPPAGE_BPS = 5000;

const WARN_HIGH_BPS = 500;
const WARN_LOW_BPS = 10;

/** A typed percentage ("0.5", "3") to whole bps, or null when it is not a usable value. */
export function percentToBps(text: string): number | null {
  if (!/^\d*\.?\d+$/.test(text.trim())) return null;
  const bps = Math.round(Number(text) * 100);
  return bps >= MIN_SLIPPAGE_BPS && bps <= MAX_SLIPPAGE_BPS ? bps : null;
}

export function bpsToPercent(bps: number): string {
  return `${Number((bps / 100).toFixed(2))}%`;
}

/** A wide tolerance invites sandwich attacks; a tight one fails when the price moves. */
export function slippageWarning(bps: number | null): string | null {
  if (bps === null) return null;
  if (bps > WARN_HIGH_BPS) return "High slippage: you may get a much worse price and attract sandwich bots.";
  if (bps < WARN_LOW_BPS) return "Very low slippage: the swap may fail if the price moves.";
  return null;
}
