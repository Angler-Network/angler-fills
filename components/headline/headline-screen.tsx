"use client";

import { useHeadlineArm } from "@/hooks/use-headline-arm";
import { useHeadlineBacktest } from "@/hooks/use-headline-backtest";
import type { RuleFormValues } from "@/lib/headline/view/rule-form";
import { formatUtcClock } from "@/lib/report/view/format-time";
import { ModeBadge } from "@/components/ui/mode-badge";
import { ArmPanel } from "./arm-panel";
import { BacktestPanel } from "./backtest-panel";
import { RuleForm } from "./rule-form";
import type { RecordedToken } from "@/lib/coingecko/manifest";
import { PageIntro } from "@/components/ui/page-intro";
import { TriggerResult } from "./trigger-result";
import { MS_PER_SECOND } from "@/lib/time";

type HeadlineScreenProps = {
  /** The form's start values, from configuration. The page runs them once. */
  initial: RuleFormValues;
  tokens: readonly RecordedToken[];
  demoMode: boolean;
  quoteAssets: readonly string[];
  /** Seconds between the polls of an armed rule, from configuration. */
  pollSeconds: number;
  /** A quote older than this cannot be signed. */
  quoteMaxAgeSeconds: number;
};

/** The Headline Orders backtest: the rule form and the backtest of the last rule run. */
export function HeadlineScreen({
  initial,
  tokens,
  demoMode,
  quoteAssets,
  pollSeconds,
  quoteMaxAgeSeconds,
}: HeadlineScreenProps) {
  const backtest = useHeadlineBacktest(initial);
  const { rule } = backtest;
  const arm = useHeadlineArm({ rule, demoMode, pollSeconds, quoteMaxAgeSeconds });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <h1 className="text-title text-app-ink">Headline Orders</h1>
        <ModeBadge demoMode={demoMode} />
      </div>
      <PageIntro>
        A Headline Order trades on news, not on a price. Write a rule, test it on the past news of a token below, then
        arm it further down: while this tab is open it watches for matching news and asks your wallet to sign.
      </PageIntro>
      <RuleForm
        values={backtest.values}
        onChange={backtest.change}
        tokens={tokens}
        demoMode={demoMode}
        quoteAssets={quoteAssets}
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
        poll={arm.poll}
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
