import { NewsRow } from "@/components/headline/arm/news-row";
import { useEffect, useRef } from "react";
import { SwapResult } from "@/components/swap/swap-result";
import { Button } from "@/components/ui/button";
import { SourceChip } from "@/components/ui/source-chip";
import { PROVIDERS } from "@/lib/shared/links";
import type { Evaluation } from "@/lib/headline/arm/trigger/evaluate-trigger";
import type { TriggerState } from "@/hooks/headline/use-headline-arm";
import type { SubmitState } from "@/hooks/swap/use-swap-submit";
import type { ArmNews } from "@/lib/headline/arm/api";
import { reasonText, verdictSentence } from "@/lib/headline/view/arm/guard-view";
import { formatUsdSize } from "@/lib/shared/format";
import { formatUtcIso } from "@/lib/shared/format-time";
import { Notice } from "@/components/ui/notice";
import { Card } from "@/components/ui/card";
import type { Side } from "@/lib/headline/types";
import { TriggerTimeline } from "./trigger-timeline";
import { GuardRows, QuoteRows } from "./decision-inputs";

type TriggerResultProps = {
  trigger: TriggerState;
  sign: SubmitState;
  demoMode: boolean;
  /** The trigger is a replay of a past headline: nothing is sent. */
  replayed: boolean;
  sizeUsd: string;
  /** The rule's token and side: the timeline prices its moments in that token's pool. */
  token: string;
  side: Side;
  canRetry: boolean;
  onRetry: () => void;
};

function Article({ item }: { item: ArmNews }) {
  return (
    <NewsRow {...item} importance={item.importanceScore} meta={`Published ${formatUtcIso(item.publishedAt)}`}>
      <p className="mt-1.5 text-[11px] text-app-muted">
        Importance {item.importanceScore}. Angler read it {formatUtcIso(item.ingestedAt)}; published{" "}
        {formatUtcIso(item.publishedAt)}. The app counts it from the time it was read.
      </p>
    </NewsRow>
  );
}

type DecisionProps = {
  evaluation: Evaluation;
  demoMode: boolean;
  replayed: boolean;
  sign: SubmitState;
  unsent: string | null;
};

function allowedText(demoMode: boolean, replayed: boolean, unsent: string | null): string {
  if (demoMode) return "Demo mode: the wallet is not asked and nothing is signed.";
  if (replayed) return "A real match would ask your wallet to sign. A replay asks nothing and sends nothing.";
  if (unsent !== null) return `Matched, not sent: ${unsent}.`;
  return "Your wallet is asked to sign; the app never signs by itself.";
}

function Decision({ evaluation, demoMode, replayed, sign, unsent }: DecisionProps) {
  const { guard } = evaluation;
  return (
    <div className="flex flex-col gap-2">
      {guard.allowed ? (
        <div role="status" className="flex flex-col gap-1">
          <p className="text-setting-title text-app-ink">✓ {verdictSentence(guard, evaluation.costPoolName)}</p>
          <p className="text-control text-app-muted">{allowedText(demoMode, replayed, unsent)}</p>
        </div>
      ) : (
        <div role="alert" className="flex flex-col gap-1">
          <p className="text-setting-title text-app-danger">{verdictSentence(guard, evaluation.costPoolName)}</p>
          <p className="text-control text-app-muted">Nothing is signed.</p>
        </div>
      )}
      <details className="flex flex-col gap-2">
        <summary className="cursor-pointer text-control text-app-muted">The inputs of the decision</summary>
        {!guard.allowed && (
          <ul className="list-disc pl-5 text-control text-app-danger">
            {guard.reasons.map((reason) => (
              <li key={reason.kind}>{reasonText(reason, evaluation.costPoolName)}</li>
            ))}
          </ul>
        )}
        <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-caption">
          <QuoteRows evaluation={evaluation} />
          <GuardRows evaluation={evaluation} />
        </dl>
      </details>
      <div className="flex flex-wrap items-center gap-1.5">
        <SourceChip
          subject="Guard inputs"
          provider={PROVIDERS.coingecko}
          provenance={evaluation.inputsProvenance}
          detail="pool liquidity is today's value"
        />
        {evaluation.quoteProvenance !== null && (
          <SourceChip subject="Quote" provider={{ name: "Jupiter" }} provenance={evaluation.quoteProvenance} />
        )}
      </div>
      {guard.allowed && <SwapResult state={sign} />}
    </div>
  );
}

/** What a trigger did: the article, the guard's decision with its numbers, and the wallet's part when it was allowed. */
export function TriggerResult({
  trigger,
  sign,
  demoMode,
  replayed,
  sizeUsd,
  token,
  side,
  canRetry,
  onRetry,
}: TriggerResultProps) {
  const box = useRef<HTMLDivElement>(null);
  const shown = trigger.status !== "idle";
  // The result opens under the arm panel, below the screen on a phone: bring it into view as the backtest does. Again
  // when the decision arrives, because the card is then taller and its top can reach the top of the screen.
  const { status } = trigger;
  useEffect(() => {
    if (status !== "idle") box.current?.scrollIntoView({ block: "start" });
  }, [status]);
  if (!shown) return null;
  return (
    <div ref={box} className="scroll-mt-4">
      <Card titleId="trigger-title" title={`${replayed ? "Replay" : "Trigger"}: ${formatUsdSize(sizeUsd)} entry`}>
        {replayed && <p className="text-control text-app-muted">Replay. Nothing is sent.</p>}
        {trigger.item !== null && <Article item={trigger.item} />}
        {trigger.status === "checking" && <Notice>Getting a quote and running the guard…</Notice>}
        {trigger.status === "error" && <Notice tone="error">{trigger.message} Nothing was signed.</Notice>}
        {trigger.status === "decided" && (
          <Decision
            evaluation={trigger.evaluation}
            demoMode={demoMode}
            replayed={replayed}
            sign={sign}
            unsent={trigger.unsent}
          />
        )}
        {trigger.status === "decided" && (
          <section
            aria-label="From the headline to the order"
            className="flex flex-col gap-2 border-t border-app-hairline pt-3"
          >
            <h3 className="text-control font-semibold text-app-ink">From the headline to the order</h3>
            <TriggerTimeline
              token={token}
              side={side}
              item={trigger.item}
              matchedAtMs={trigger.matchedAtMs}
              sign={sign}
            />
          </section>
        )}
        {canRetry && (
          <div>
            <Button type="button" variant="secondary" onClick={onRetry}>
              Try this headline again
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}
