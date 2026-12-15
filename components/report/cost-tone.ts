import type { CostLevels } from "@/lib/pretrade/cost-level";
import { BPS_SCALE, parseDecimal } from "@/lib/shared/money";

/**
 * The colour of a cost by its level, with the swap card's levels (`SWAP_COST_MEDIUM_BPS`, `SWAP_COST_HIGH_BPS`): plain
 * below the medium level, the warning colour from it, and in bold above the high one. A negative cost (the swap beat
 * the market price) is a gain, so green. Red is kept for losses and price moves.
 */
export function costRateClass(costBps: string, levels: CostLevels): string {
  const bps = parseDecimal(costBps);
  if (bps.lt(0)) return "text-app-up";
  if (bps.gt(levels.highBps)) return "font-semibold text-app-warn";
  if (bps.gte(levels.mediumBps)) return "text-app-warn";
  return "text-app-ink";
}

/** The same for a cost given as a share of the value (0.01 is 1%). */
export function costShareClass(share: string, levels: CostLevels): string {
  return costRateClass(parseDecimal(share).times(BPS_SCALE).toString(), levels);
}
