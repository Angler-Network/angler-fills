import type { PricedTrade, TradeResult } from "../types";

/** A trade with an entry and an exit price, whether or not it was taken. */
export function isPricedTrade(trade: TradeResult): trade is PricedTrade {
  return trade.status === "taken" || trade.status === "blocked_by_cost" || trade.status === "blocked_no_edge";
}
