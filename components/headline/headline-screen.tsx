"use client";

import { useState } from "react";
import { useHeadlineArm } from "@/hooks/use-headline-arm";
import { useHeadlineBacktest } from "@/hooks/use-headline-backtest";
import type { Rule } from "@/lib/headline/types";
import type { RuleFormValues } from "@/lib/headline/view/rule-form";
import { readRuleForm } from "@/lib/headline/view/rule-form";
import { formatUtcSecond } from "@/lib/report/view/format-time";
import { ArmPanel } from "./arm-panel";
import { BacktestContent } from "./backtest-content";
import { RuleForm, type TokenOption } from "./rule-form";
import { TriggerResult } from "./trigger-result";

const MS_PER_SECOND = 1000;

type HeadlineScreenProps = {
  /** The form's start values, from configuration. The page runs them once. */
  initial: RuleFormValues;
  tokens: readonly TokenOption[];
  demoMode: boolean;
  /** Seconds between the polls of an armed rule, from configuration. */
  pollSeconds: number;
  /** A quote older than this cannot be signed. */
  quoteMaxAgeSeconds: number;
};

/** The Headline Orders backtest: the rule form and the backtest of the last rule run. */
export function HeadlineScreen({ initial, tokens, demoMode, pollSeconds, quoteMaxAgeSeconds }: HeadlineScreenProps) {
  const [rule, setRule] = useState<Rule | null>(() => readRuleForm(initial).rule);
  const backtest = useHeadlineBacktest(rule);
  const arm = useHeadlineArm({ rule, demoMode, pollSeconds, quoteMaxAgeSeconds });

  return (
    <div className="flex flex-col gap-4">
      <RuleForm initial={initial} tokens={tokens} busy={backtest.status === "loading"} onRun={setRule} />
      <ArmPanel
        demoMode={demoMode}
        armed={arm.armed}
        armBlock={arm.armBlock}
        hasRule={rule !== null}
        busy={arm.trigger.status === "checking"}
        pollSeconds={pollSeconds}
        lastPoll={
          arm.poll.lastPollAt === null ? null : formatUtcSecond(Math.floor(arm.poll.lastPollAt / MS_PER_SECOND))
        }
        pollError={arm.poll.error}
        pollTruncated={arm.poll.truncated}
        onArm={arm.arm}
        onDisarm={arm.disarm}
        onReplay={arm.replay}
      />
      {rule !== null && (
        <TriggerResult
          trigger={arm.trigger}
          sign={arm.sign}
          demoMode={demoMode}
          sizeUsd={rule.sizeUsd}
          canRetry={arm.canRetry}
          onRetry={arm.retry}
        />
      )}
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
