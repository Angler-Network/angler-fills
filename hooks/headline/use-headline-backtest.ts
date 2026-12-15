"use client";

import { useState } from "react";
import { backtestResponseSchema, backtestUrl } from "@/lib/headline/schema/api";
import type { BacktestResponse } from "@/lib/headline/schema/api";
import type { Rule, RulePatch } from "@/lib/headline/types";
import { readRuleForm, type RuleFormValues } from "@/lib/headline/view/rule/rule-form";
import { rulePageUrl } from "@/lib/headline/view/rule/rule-link";
import { type QueryState, useApiQuery } from "../use-api-query";

type Run = {
  /** Null when the form holds no valid rule. */
  rule: Rule | null;
  /** 0 for the run the page starts with, then one more for each run the user starts. */
  id: number;
  /** Epoch milliseconds when the user started the run. Null for the run the page starts with. */
  startedAt: number | null;
};

export type HeadlineBacktest = {
  values: RuleFormValues;
  change: (name: keyof RuleFormValues, value: string) => void;
  /** Runs the form's rule. Every call asks the route again, also when nothing changed. */
  run: () => void;
  /** Runs the rule of the shown result with the fields of `patch` changed, and sets the form's fields to them. */
  runWithChange: (patch: RulePatch) => void;
  state: QueryState<BacktestResponse>;
  /** The rule of the last run: what the arm panel arms. */
  rule: Rule | null;
  runId: number;
  startedAt: number | null;
};

/** The rule form and the backtest of the rule the user ran last. The page runs the form's start values once. */
export function useHeadlineBacktest(initial: RuleFormValues): HeadlineBacktest {
  const [values, setValues] = useState(initial);
  const [last, setLast] = useState<Run>(() => ({ rule: readRuleForm(initial).rule, id: 0, startedAt: null }));
  const state = useApiQuery(last.rule === null ? null : backtestUrl(last.rule), backtestResponseSchema, last.id);

  function start(rule: Rule | null) {
    if (rule === null) return;
    const startedAt = Date.now();
    setLast((previous) => ({ rule, id: previous.id + 1, startedAt }));
    // The address bar holds the rule that was run, so the link a reader copies opens the same result. No navigation:
    // the page has the result already.
    window.history.replaceState(window.history.state, "", rulePageUrl(rule));
  }

  return {
    values,
    change: (name, value) => setValues((current) => ({ ...current, [name]: value })),
    run: () => start(readRuleForm(values).rule),
    runWithChange: (patch) => {
      const fields = Object.fromEntries(Object.entries(patch).map(([name, value]) => [name, String(value)]));
      setValues((current) => ({ ...current, ...fields }));
      start(last.rule && { ...last.rule, ...patch });
    },
    state,
    rule: last.rule,
    runId: last.id,
    startedAt: last.startedAt,
  };
}
