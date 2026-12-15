import { formatRate, formatUsdSize } from "@/lib/shared/format";
import type { Rule } from "@/lib/headline/types";

/** The rule in one line: what the armed rule watches and trades, so the form can change without hiding it. */
export function ruleSummary(rule: Rule, symbol: string): string {
  const keyword = rule.keyword === "" ? "" : ` with "${rule.keyword}" in the headline`;
  return `${rule.side === "buy" ? "buy" : "sell"} ${symbol} on news of importance ${rule.minImportance} or more${keyword}, ${formatUsdSize(rule.sizeUsd)} per trade, held ${rule.holdingMinutes} minutes, cost limit ${formatRate(rule.maxCostBps)}`;
}
