import { backtestQuerySchema } from "@/lib/headline/schema/api";
import {
  HOLDING_MINUTES_MAX,
  IMPORTANCE_MAX,
  IMPORTANCE_MIN,
  KEYWORD_MAX_LENGTH,
  type Rule,
} from "@/lib/headline/types";

/** The fields as the user typed them. The same names and text as the route's query. */
export type RuleFormValues = {
  token: string;
  /** `buy` or `sell`. */
  side: string;
  minImportance: string;
  keyword: string;
  sizeUsd: string;
  holdingMinutes: string;
  maxCostBps: string;
};

/** One message per field that holds a value the route would refuse, in words that say what to enter. */
export type FieldIssues = Partial<Record<keyof RuleFormValues, string>>;

export type RuleFormResult = { rule: Rule; issues: Record<string, never> } | { rule: null; issues: FieldIssues };

const MESSAGES: Record<keyof RuleFormValues, string> = {
  token: "Pick a token or paste a mint address",
  side: "Pick buy or sell",
  minImportance: `Enter a whole number from ${IMPORTANCE_MIN} to ${IMPORTANCE_MAX}`,
  keyword: `At most ${KEYWORD_MAX_LENGTH} characters`,
  sizeUsd: "Enter an amount above 0",
  holdingMinutes: `Enter whole minutes from 1 to ${HOLDING_MINUTES_MAX}`,
  maxCostBps: "Enter a number at or above 0",
};

function isField(name: unknown): name is keyof RuleFormValues {
  return typeof name === "string" && name in MESSAGES;
}

/** Checks the form with the route's own schema, so the page never sends a rule the route would refuse. */
export function readRuleForm(values: RuleFormValues): RuleFormResult {
  const parsed = backtestQuerySchema.safeParse(values);
  if (parsed.success) return { rule: parsed.data, issues: {} };
  const issues: FieldIssues = {};
  for (const { path } of parsed.error.issues) {
    const [field] = path;
    if (isField(field)) issues[field] ??= MESSAGES[field];
  }
  return { rule: null, issues };
}

/** What the token field says about where a token comes from, true for the mode and for what the demo recorded. */
export function tokenHint(demoMode: boolean, recordedCount: number): string {
  if (!demoMode) return "Search a token below, or paste its mint address";
  if (recordedCount === 0) return "The demo has no news or candles for this token: use live mode.";
  return "Pick a recorded token below. The demo has no news or candles for another token: use live mode for that.";
}
