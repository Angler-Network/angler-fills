import { runBacktest } from "./backtest";
import { IMPORTANCE_MIN } from "./types";
import type { BacktestInput, BacktestResult, NewsInput } from "./types";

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
 * For a backtest that listed no trade: the highest minimum importance that still matches an item, and the trades the
 * rule takes with it. Null when the rule listed a trade, when there is no item, or when even that minimum takes no
 * trade: then the cause is the cost or the prices, and a lower minimum would not help.
 */
export function suggestMinImportance(input: BacktestInput, result: BacktestResult): Suggestion | null {
  if (result.trades.length > 0) return null;
  const highest = highestImportance(input.news);
  if (highest === null) return null;
  const minImportance = Math.max(IMPORTANCE_MIN, Math.floor(highest));
  const { totals } = runBacktest({ ...input, rule: { ...input.rule, minImportance } });
  return totals.taken > 0 ? { minImportance, trades: totals.taken } : null;
}
