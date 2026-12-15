"use client";

import { guardEvidenceOf } from "@/lib/headline/view/arm/guard-evidence";
import { useMemo, useState } from "react";
import { useHeadlineArm } from "@/hooks/headline/use-headline-arm";
import { useHeadlineBacktest } from "@/hooks/headline/use-headline-backtest";
import { useLiveQuery } from "@/hooks/use-live-query";
import { mainPoolSchema, poolUrl } from "@/lib/pretrade/api";
import { useNewsProfile } from "@/hooks/headline/use-news-profile";
import { useReplayOnLoad } from "@/hooks/headline/use-replay-on-load";
import { replayHeadlines } from "@/lib/headline/arm/replay-items";
import { blockingSizeOn } from "@/lib/headline/view/arm/blocking-size";
import { stepReplay } from "@/lib/headline/view/arm/replay-chain";
import type { RuleFormValues } from "@/lib/headline/view/rule/rule-form";
import { formatUtcClock } from "@/lib/shared/format-time";
import { ModeBadge } from "@/components/ui/mode-badge";
import { ArmPanel } from "./arm/arm-panel";
import { ArmSheet } from "./arm/arm-sheet";
import { BacktestPanel } from "./backtest/backtest-panel";
import { RuleForm } from "./rule/rule-form";
import type { RecordedToken } from "@/lib/coingecko/recording/manifest";
import { PageIntro } from "@/components/ui/page-intro";
import { Notice } from "@/components/ui/notice";
import { invalidLinkText, rulePageUrl } from "@/lib/headline/view/rule/rule-link";
import { ReplayChain } from "./arm/replay-chain";
import { TriggerResult } from "./arm/trigger-result";
import { MS_PER_SECOND } from "@/lib/shared/time";

type HeadlineScreenProps = {
  /** The form's start values, from configuration. The page runs them once. */
  initial: RuleFormValues;
  tokens: readonly RecordedToken[];
  demoMode: boolean;
  quoteAssets: readonly string[];
  /** Seconds between the polls of an armed rule, from configuration. */
  pollSeconds: number;
  /** Trade rows the backtest renders before the reader asks for all of them. */
  tableMaxRows: number;
  /** A quote older than this cannot be signed. */
  quoteMaxAgeSeconds: number;
  /** The fields of the page's link that were not a valid rule: the page then runs the defaults and says so. */
  invalidLink: readonly (keyof RuleFormValues)[];
  /** The link asked to replay the newest priced headline of its rule's backtest, step by step, once it is read. */
  replayOnLoad: boolean;
};

/** The Headline Orders backtest: the rule form and the backtest of the last rule run. */
export function HeadlineScreen({
  initial,
  tokens,
  demoMode,
  quoteAssets,
  pollSeconds,
  tableMaxRows,
  quoteMaxAgeSeconds,
  invalidLink,
  replayOnLoad,
}: HeadlineScreenProps) {
  const backtest = useHeadlineBacktest(initial);
  const profile = useNewsProfile(backtest.values.token);
  const { rule } = backtest;
  const result = backtest.state.status === "ready" ? backtest.state.data : null;
  const headlines = useMemo(() => (result === null ? [] : replayHeadlines(result)), [result]);
  const edge = useMemo(() => (result === null ? null : guardEvidenceOf(result)), [result]);
  const arm = useHeadlineArm({ rule, edge, headlines, demoMode, pollSeconds, quoteMaxAgeSeconds });
  const pool = useLiveQuery(poolUrl(rule?.token ?? backtest.values.token), mainPoolSchema);
  // The guard measures the share on the backtest's cost pool, so the size is a share of that pool and of no other.
  const blockingSize =
    rule !== null && pool.status === "ready" && result !== null
      ? blockingSizeOn(result.costPool, pool.data.thinLiquidityTradeShare)
      : null;
  // The step-by-step replay is for the rule the link opened: it ends when the reader runs another one or arms this one.
  const step = useMemo(() => stepReplay(backtest.state, rule?.side ?? null), [backtest.state, rule]);
  const stepMode = replayOnLoad && backtest.runId === 0;
  useReplayOnLoad(stepMode && step.kind === "ready" ? step.newsId : null, arm.replayItem);
  const chainShown = stepMode && !arm.armed && (arm.replayed || arm.trigger.status === "idle");
  const replayableIds = useMemo(() => new Set(headlines.map((item) => String(item.id))), [headlines]);
  // On a phone the arm card is a sheet. It closes when a trigger starts, so the result under it is what the reader sees.
  const [sheetOpen, setSheetOpen] = useState(false);
  const [seenTrigger, setSeenTrigger] = useState(arm.trigger.status);
  if (seenTrigger !== arm.trigger.status) {
    setSeenTrigger(arm.trigger.status);
    if (arm.trigger.status === "checking") setSheetOpen(false);
  }

  return (
    <div className="flex flex-col gap-4 max-md:pb-20">
      <div className="flex items-center gap-2">
        <h1 className="text-setting-title text-app-ink">Headline orders</h1>
        <ModeBadge demoMode={demoMode} />
      </div>
      <PageIntro>
        A headline order trades on news, not on a price. Write a rule and test it on the past news of a token, then arm
        it: while this tab is open it watches for matching news and asks your wallet to sign.
      </PageIntro>
      {invalidLinkText(invalidLink) !== null && <Notice tone="error">{invalidLinkText(invalidLink)}</Notice>}
      {chainShown && (
        <ReplayChain
          step={step}
          response={result}
          trigger={arm.trigger}
          busy={arm.busy}
          onReplay={() => step.kind === "ready" && arm.replayItem(step.newsId)}
        />
      )}
      {/* From 1,280 px the rule and the arm card share the top, the arm card in view while the rule is edited; the result spans the width under them. */}
      <div className="grid items-start gap-4 xl:grid-cols-12">
        <div className="min-w-0 xl:col-span-8">
          <RuleForm
            values={backtest.values}
            onChange={backtest.change}
            tokens={tokens}
            profile={profile}
            demoMode={demoMode}
            quoteAssets={quoteAssets}
            busy={backtest.state.status === "loading"}
            lastRun={
              backtest.startedAt === null ? null : formatUtcClock(Math.floor(backtest.startedAt / MS_PER_SECOND))
            }
            onRun={backtest.run}
            shareUrl={rule === null ? null : rulePageUrl(rule)}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-4 xl:sticky xl:top-4 xl:col-span-4 xl:max-h-[calc(100vh-2rem)] xl:overflow-y-auto">
          <ArmSheet
            open={sheetOpen}
            onOpen={() => setSheetOpen(true)}
            onClose={() => setSheetOpen(false)}
            label={demoMode ? "Replay a headline" : "Arm this rule"}
            armed={arm.armed}
          >
            <ArmPanel
              demoMode={demoMode}
              armed={arm.armed}
              armBlock={arm.armBlock}
              rule={rule}
              busy={arm.busy}
              canReplay={rule !== null && edge !== null && rule.side === "buy" && (demoMode || headlines.length > 0)}
              edge={result?.result.edge ?? null}
              edgeConfirmed={arm.edgeConfirmed}
              onConfirmEdge={arm.confirmEdge}
              symbol={result?.token.symbol ?? "the token"}
              pollSeconds={pollSeconds}
              poll={arm.poll}
              onArm={arm.arm}
              onDisarm={arm.disarm}
              onReplay={arm.replay}
              blockingSize={blockingSize}
              liquidityProvenance={result?.poolProvenance ?? null}
              onTryBlocked={() => {
                if (blockingSize === null) return;
                setSheetOpen(false);
                backtest.runWithChange({ sizeUsd: blockingSize.sizeUsd });
              }}
            />
          </ArmSheet>
          {rule !== null && !chainShown && (
            <TriggerResult
              trigger={arm.trigger}
              sign={arm.sign}
              demoMode={demoMode}
              replayed={arm.replayed}
              sizeUsd={rule.sizeUsd}
              token={rule.token}
              side={rule.side}
              canRetry={arm.canRetry}
              onRetry={arm.retry}
            />
          )}
        </div>
      </div>
      <BacktestPanel
        state={backtest.state}
        runId={backtest.runId}
        onChangeRule={backtest.runWithChange}
        tableMaxRows={tableMaxRows}
        replay={{
          ids: replayableIds,
          disabled: rule === null || rule.side === "sell" || arm.busy,
          onReplay: arm.replayItem,
        }}
      />
    </div>
  );
}
