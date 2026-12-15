import { Money, parseDecimal, toDecimalString } from "@/lib/shared/money";
import type { PricedTrade, Totals, TradeResult } from "../types";

function count(trades: readonly TradeResult[], status: TradeResult["status"]): number {
  return trades.filter((trade) => trade.status === status).length;
}

export type NewsCounts = Pick<Totals, "newsItems" | "duplicateNews" | "belowImportance">;

/**
 * Totals of one backtest. PnL and hit rate cover taken trades only; a blocked trade is listed with what it would have made
 * and is not counted. net = gross - cost, per trade and in total.
 */
export function summarize(counts: NewsCounts, trades: readonly TradeResult[]): Totals {
  const taken = trades.filter((trade): trade is PricedTrade => trade.status === "taken");
  const sum = (pick: (trade: PricedTrade) => string) =>
    taken.reduce((total, trade) => total.plus(parseDecimal(pick(trade))), new Money(0));
  const winners = taken.filter((trade) => parseDecimal(trade.netUsd).gt(0)).length;
  return {
    ...counts,
    taken: taken.length,
    blockedByCost: count(trades, "blocked_by_cost"),
    blockedNoEdge: count(trades, "blocked_no_edge"),
    noPrice: count(trades, "no_price"),
    skippedLate: count(trades, "skipped_late"),
    skippedOverlap: count(trades, "skipped_overlap"),
    grossPnlUsd: toDecimalString(sum((trade) => trade.grossUsd)),
    costUsd: toDecimalString(sum((trade) => trade.realisedCost.totalUsd)),
    netPnlUsd: toDecimalString(sum((trade) => trade.netUsd)),
    winners,
    hitRate: taken.length === 0 ? null : toDecimalString(new Money(winners).div(taken.length)),
  };
}
