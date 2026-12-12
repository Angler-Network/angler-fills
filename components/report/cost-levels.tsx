"use client";

import { createContext, type ReactNode, useContext } from "react";
import type { CostLevels } from "@/lib/pretrade/cost-level";
import { costRateClass, costShareClass } from "./cost-tone";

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
