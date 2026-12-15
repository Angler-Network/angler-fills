import { ruleQuery } from "@/lib/headline/schema/api";
import type { Rule } from "@/lib/headline/types";
import { readRuleForm, type RuleFormValues } from "./rule-form";

const PAGE_PATH = "/headline";

const REPLAY_PARAM = "replay";
/** The one value of `replay`: the newest headline of the backtest that has both candles. */
const REPLAY_NEWEST = "newest";
/** The id of the "entry later" card, and the fragment that opens the page on it. */
export const LATE_ENTRY_ANCHOR = "late-entry";

/** The page's link to a rule: open it and the page fills the form with the rule and runs it. */
export function rulePageUrl(rule: Rule): string {
  return `${PAGE_PATH}?${ruleQuery(rule)}`;
}

/** The page's link to a rule that, once its backtest is read, also replays its newest priced headline step by step. */
export function replayPageUrl(rule: Rule): string {
  const query = ruleQuery(rule);
  query.set(REPLAY_PARAM, REPLAY_NEWEST);
  return `${PAGE_PATH}?${query}`;
}

/** The page's link to a rule that, once its backtest is read, shows its "entry later" card. */
export function lateEntryPageUrl(rule: Rule): string {
  return `${rulePageUrl(rule)}#${LATE_ENTRY_ANCHOR}`;
}

type SearchParams = Readonly<Record<string, string | string[] | undefined>>;

/** The link asks for the step-by-step replay. Only on a valid rule: the page never replays a rule the reader did not ask for. */
export function readReplayLink(params: SearchParams, link: RuleLink): boolean {
  return params[REPLAY_PARAM] === REPLAY_NEWEST && link.invalid.length === 0;
}

export type RuleLink = {
  /** What the form starts with: the link's rule, or the defaults when it held none or an invalid one. */
  values: RuleFormValues;
  /** The fields of the link that were not valid, by name. Empty when the link was valid or held no rule. */
  invalid: (keyof RuleFormValues)[];
};

/**
 * Reads a rule from the page's query; a field the link does not hold keeps its default, so the spot screen's link with
 * the token only still works. The rule is checked with the route's own schema: a valid one is the rule, an invalid one
 * gives the defaults and names the fields, so the page never runs a rule the reader did not ask for.
 */
export function readRuleLink(params: SearchParams, defaults: RuleFormValues): RuleLink {
  const given: Partial<RuleFormValues> = {};
  for (const name of Object.keys(defaults) as (keyof RuleFormValues)[]) {
    const value = params[name];
    if (typeof value === "string") given[name] = value;
  }
  const values = { ...defaults, ...given };
  const { issues } = readRuleForm(values);
  const invalid = Object.keys(issues) as (keyof RuleFormValues)[];
  return { values: invalid.length === 0 ? values : defaults, invalid };
}

const FIELD_NAMES: Record<keyof RuleFormValues, string> = {
  token: "token",
  side: "side",
  minImportance: "minimum importance",
  keyword: "keyword",
  sizeUsd: "size",
  holdingMinutes: "holding time",
  maxCostBps: "cost limit",
};

/** The line the page shows for a link it could not use. Null when it could. */
export function invalidLinkText(invalid: readonly (keyof RuleFormValues)[]): string | null {
  if (invalid.length === 0) return null;
  return `The link had an invalid rule: ${invalid.map((name) => FIELD_NAMES[name]).join(", ")}. The default rule is shown.`;
}
