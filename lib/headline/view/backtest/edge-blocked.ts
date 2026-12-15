import { formatUsd } from "@/lib/shared/format";
import { Money, parseDecimal, toDecimalString } from "@/lib/shared/money";
import type { TradeResult } from "@/lib/headline/types";

/** What the trades the edge check blocked would have netted, as text. Null when it blocked none. */
export function edgeBlockedSummary(
  trades: readonly TradeResult[],
): { count: number; netText: string; winners: number } | null {
  const blocked = trades.flatMap((trade) => (trade.status === "blocked_no_edge" ? [trade] : []));
  if (blocked.length === 0) return null;
  const net = blocked.reduce((total, trade) => total.plus(parseDecimal(trade.netUsd)), new Money(0));
  return {
    count: blocked.length,
    netText: formatUsd(toDecimalString(net)),
    winners: blocked.filter((trade) => parseDecimal(trade.netUsd).gt(0)).length,
  };
}
