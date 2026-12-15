import { runBacktest } from "./backtest";
import { IMPORTANCE_MIN } from "../types";
import type { BacktestInput, BacktestResult, NewsInput } from "../types";

export type Suggestion = {
  /** A whole number, as the rule's minimum importance is. */
  minImportance: number;
  /** Trades the rule takes at that minimum, from the same backtest run again. */
  trades: number;
};

/** The highest importance among the items the engine ran on. Null when it ran on none. */
export function highestImportance(news: readonly NewsInput[]): number | null {
  return news.reduce<number | null>(
    (highest, item) => (highest === null || item.importanceScore > highest ? item.importanceScore : highest),
    null,
  );
}

/**
 * For a backtest that listed no trade: the highest minimum importance that takes a trade, and the trades the rule takes
 * with it. It tries the distinct scores of the items from the highest down, because the item with the highest score can
 * itself take no trade (late, no exit candle yet, blocked by the cost). Null when the rule listed a trade, when there
 * is no item, or when no minimum takes a trade: then the cause is the cost or the prices.
 */
export function suggestMinImportance(input: BacktestInput, result: BacktestResult): Suggestion | null {
  if (result.trades.length > 0) return null;
  const minimums = new Set(input.news.map((item) => Math.max(IMPORTANCE_MIN, Math.floor(item.importanceScore))));
  for (const minImportance of [...minimums].sort((a, b) => b - a)) {
    const { totals } = runBacktest({ ...input, rule: { ...input.rule, minImportance } });
    if (totals.taken > 0) return { minImportance, trades: totals.taken };
  }
  return null;
}
