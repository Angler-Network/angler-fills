"use client";

import { useHeadlineArm } from "@/hooks/use-headline-arm";
import { useHeadlineBacktest } from "@/hooks/use-headline-backtest";
import type { RuleFormValues } from "@/lib/headline/view/rule-form";
import { formatUtcClock, formatUtcSecond } from "@/lib/report/view/format-time";
import { ArmPanel } from "./arm-panel";
import { BacktestPanel } from "./backtest-panel";
import { RuleForm, type TokenOption } from "./rule-form";
import { TriggerResult } from "./trigger-result";
import { MS_PER_SECOND } from "@/lib/time";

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
  const backtest = useHeadlineBacktest(initial);
  const { rule } = backtest;
  const arm = useHeadlineArm({ rule, demoMode, pollSeconds, quoteMaxAgeSeconds });

  return (
    <div className="flex flex-col gap-4">
      <RuleForm
        values={backtest.values}
        onChange={backtest.change}
        tokens={tokens}
        busy={backtest.state.status === "loading"}
        lastRun={backtest.startedAt === null ? null : formatUtcClock(Math.floor(backtest.startedAt / MS_PER_SECOND))}
        onRun={backtest.run}
      />
      <BacktestPanel state={backtest.state} runId={backtest.runId} onUseSuggestion={backtest.runWithMinImportance} />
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
    </div>
  );
}
