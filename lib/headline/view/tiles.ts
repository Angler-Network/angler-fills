import { Money, parseDecimal, toDecimalString } from "@/lib/shared/money";
import type { TradeResult } from "@/lib/headline/types";

/** The mean round-trip cost in bps of the taken trades, at their realised size. Null with none. */
export function averageRoundTripBps(trades: readonly TradeResult[]): string | null {
  const taken = trades.filter((trade) => trade.status === "taken");
  if (taken.length === 0) return null;
  const sum = taken.reduce(
    (total, trade) => total.plus("realisedCost" in trade ? parseDecimal(trade.realisedCost.totalBps) : 0),
    new Money(0),
  );
  return toDecimalString(sum.div(taken.length));
}
