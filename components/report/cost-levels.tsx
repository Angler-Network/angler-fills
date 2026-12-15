"use client";

import { createContext, type ReactNode, useContext } from "react";
import type { CostLevels } from "@/lib/pretrade/cost-level";
import { BPS_SCALE, parseDecimal } from "@/lib/shared/money";

/**
 * The colour of a cost by its level, with the swap card's levels (`SWAP_COST_MEDIUM_BPS`, `SWAP_COST_HIGH_BPS`): plain
 * below the medium level, the warning colour from it, and in bold above the high one. A negative cost (the swap beat
 * the market price) is a gain, so green. Red is kept for losses and price moves.
 */
function costRateClass(costBps: string, levels: CostLevels): string {
  const bps = parseDecimal(costBps);
  if (bps.lt(0)) return "text-app-up";
  if (bps.gt(levels.highBps)) return "font-semibold text-app-warn";
  if (bps.gte(levels.mediumBps)) return "text-app-warn";
  return "text-app-ink";
}

/** The same for a cost given as a share of the value (0.01 is 1%). */
function costShareClass(share: string, levels: CostLevels): string {
  return costRateClass(parseDecimal(share).times(BPS_SCALE).toString(), levels);
}

const CostLevelsContext = createContext<CostLevels | null>(null);

/** The report's cost levels, for every cost figure under it: each colours itself by its level. */
export function CostLevelsProvider({ levels, children }: { levels: CostLevels; children: ReactNode }) {
  return <CostLevelsContext.Provider value={levels}>{children}</CostLevelsContext.Provider>;
}

/** The class of a cost rate in bps, or of a cost given as a share, by the report's levels. */
export function useCostTone(): { rate: (bps: string) => string; share: (share: string) => string } {
  const levels = useContext(CostLevelsContext);
  if (levels === null) throw new Error("A report cost is drawn outside the report.");
  return { rate: (bps) => costRateClass(bps, levels), share: (value) => costShareClass(value, levels) };
}
