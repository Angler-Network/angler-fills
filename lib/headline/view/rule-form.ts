import { backtestQuerySchema } from "@/lib/headline/api";
import type { Rule } from "@/lib/headline/types";

/** The fields as the user typed them. The same names and text as the route's query. */
export type RuleFormValues = {
  token: string;
  minImportance: string;
  sizeUsd: string;
  holdingMinutes: string;
  maxCostBps: string;
};

export type RuleFormResult = { rule: Rule; issues: [] } | { rule: null; issues: string[] };

/** Checks the form with the route's own schema, so the page never sends a rule the route would refuse. */
export function readRuleForm(values: RuleFormValues): RuleFormResult {
  const parsed = backtestQuerySchema.safeParse(values);
  if (parsed.success) return { rule: parsed.data, issues: [] };
  return { rule: null, issues: parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`) };
}

/** What the token field says about where a token comes from, true for the mode and for what the demo recorded. */
export function tokenHint(demoMode: boolean, recordedCount: number): string {
  if (!demoMode) return "Search a token below, or paste its mint address";
  if (recordedCount === 0) return "The demo has no news or candles for this token: use live mode.";
  return "Pick a recorded token below. The demo has no news or candles for another token: use live mode for that.";
}
