import { ruleQuery } from "@/lib/headline/api";
import type { Rule } from "@/lib/headline/types";
import { readRuleForm, type RuleFormValues } from "./rule-form";

const PAGE_PATH = "/headline";

/** The page's link to a rule: open it and the page fills the form with the rule and runs it. */
export function rulePageUrl(rule: Rule): string {
  return `${PAGE_PATH}?${ruleQuery(rule)}`;
}

type SearchParams = Readonly<Record<string, string | string[] | undefined>>;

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
