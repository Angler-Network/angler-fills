import { parseDecimal } from "@/lib/shared/money";

export type CostLevels = { mediumBps: number; highBps: number };

export type CostLevel = "low" | "medium" | "high";

/**
 * How bad the expected cost of a swap is: LOW below `mediumBps`, MEDIUM up to `highBps`, HIGH above it. A trade that is
 * a large share of a thin pool is HIGH whatever its priced cost, because the priced cost is an estimate that a thin
 * pool makes too low.
 */
export function costLevel(totalBps: string, thinPool: boolean, levels: CostLevels): CostLevel {
  const bps = parseDecimal(totalBps);
  if (thinPool || bps.gt(levels.highBps)) return "high";
  return bps.gte(levels.mediumBps) ? "medium" : "low";
}
