"use client";

import { useState } from "react";
import { useHeadlineBacktest } from "@/hooks/use-headline-backtest";
import type { Rule } from "@/lib/headline/types";
import type { RuleFormValues } from "@/lib/headline/view/rule-form";
import { readRuleForm } from "@/lib/headline/view/rule-form";
import { BacktestContent } from "./backtest-content";
import { RuleForm, type TokenOption } from "./rule-form";

type HeadlineScreenProps = {
  /** The form's start values, from configuration. The page runs them once. */
  initial: RuleFormValues;
  tokens: readonly TokenOption[];
};

/** The Headline Orders backtest: the rule form and the backtest of the last rule run. */
export function HeadlineScreen({ initial, tokens }: HeadlineScreenProps) {
  const [rule, setRule] = useState<Rule | null>(() => readRuleForm(initial).rule);
  const backtest = useHeadlineBacktest(rule);

  return (
    <div className="flex flex-col gap-4">
      <RuleForm initial={initial} tokens={tokens} busy={backtest.status === "loading"} onRun={setRule} />
      {backtest.status === "loading" && (
        <p role="status" className="rounded-card bg-app-card p-4 text-body text-app-muted">
          Reading the news and the pool&apos;s minute candles, then replaying the rule…
        </p>
      )}
      {backtest.status === "error" && (
        <p role="alert" className="rounded-card bg-app-card p-4 text-body text-app-down">
          {backtest.message}
        </p>
      )}
      {backtest.status === "ready" && <BacktestContent response={backtest.data} />}
    </div>
  );
}
