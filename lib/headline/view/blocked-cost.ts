import { Money, parseDecimal, toDecimalString } from "@/lib/shared/money";
import type { TradeResult } from "@/lib/headline/types";

/** The highest estimated cost in bps among the trades the cost limit blocked. Null with none. */
export function highestBlockedCostBps(trades: readonly TradeResult[]): string | null {
  const costs = trades.flatMap((trade) =>
    trade.status === "blocked_by_cost" ? [parseDecimal(trade.estimate.estimatedCostBps)] : [],
  );
  return costs.length === 0 ? null : toDecimalString(Money.max(...costs));
}
