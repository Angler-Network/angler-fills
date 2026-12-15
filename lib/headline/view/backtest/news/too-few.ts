import { formatRate } from "@/lib/shared/format";
import type { BacktestResponse } from "@/lib/headline/schema/api";
import { parseDecimal } from "@/lib/shared/money";
import type { Rule, RulePatch } from "@/lib/headline/types";

const LOWER_BY = 10;
const SHORTEST_HOLD_MINUTES = 5;

type Action = { label: string; patch: RulePatch };

type Plan = { reasons: string[]; actions: Action[] };

type PlanInput = {
  totals: BacktestResponse["result"]["totals"];
  rule: Rule;
  lowestMinImportance: number;
  costToClear: string | null;
};

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

/**
 * Why a result has too few trades, and the change that helps for that reason. Headlines blocked by the cost limit need a
 * higher limit; headlines with no price near the entry or the exit need a shorter hold. A lower importance only helps
 * when nothing else took the headlines, and never goes below the lowest minimum the page can run.
 */
export function tooFewTradesPlan({ totals, rule, lowestMinImportance, costToClear }: PlanInput): Plan {
  const reasons: string[] = [];
  const actions: Action[] = [];
  if (totals.blockedByCost > 0 && costToClear !== null) {
    const limit = parseDecimal(costToClear).ceil();
    reasons.push(
      `${plural(totals.blockedByCost, "headline")} blocked by the cost limit of ${formatRate(rule.maxCostBps)}.`,
    );
    actions.push({
      label: `Raise the cost limit to ${formatRate(limit.toFixed(0))}`,
      patch: { maxCostBps: limit.toFixed(0) },
    });
  }
  if (totals.noPrice > 0) {
    reasons.push(
      `${plural(totals.noPrice, "headline")} with no price near the entry or the exit: the pool trades rarely.`,
    );
    const shorter = Math.max(SHORTEST_HOLD_MINUTES, Math.floor(rule.holdingMinutes / 2));
    if (shorter < rule.holdingMinutes) {
      actions.push({ label: `Shorten the hold to ${shorter} minutes`, patch: { holdingMinutes: shorter } });
    }
  }
  const lower = Math.max(lowestMinImportance, rule.minImportance - LOWER_BY);
  const explained = totals.blockedByCost + totals.noPrice > totals.taken;
  if (!explained && lower < rule.minImportance) {
    actions.push({ label: `Lower the importance to ${lower}`, patch: { minImportance: lower } });
  }
  return { reasons, actions };
}
