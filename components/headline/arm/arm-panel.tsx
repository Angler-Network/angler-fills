import { Badge } from "@/components/ui/badge";
import { ArmedStatus } from "./armed-status";
import { Button } from "@/components/ui/button";
import { SourceChip } from "@/components/ui/source-chip";
import type { NewsPollState } from "@/lib/headline/arm/poll/poll-state";
import { PROVIDERS } from "@/lib/shared/links";
import { formatUtcIso } from "@/lib/shared/format-time";
import { Notice } from "@/components/ui/notice";
import type { EdgeCheck } from "@/lib/headline/engine/edge";
import { edgeSentence } from "@/lib/headline/view/backtest/edge-text";
import type { Rule } from "@/lib/headline/types";
import type { Provenance } from "@/lib/shared/provenance";
import { ruleSummary } from "@/lib/headline/view/rule/rule-summary";
import { type BlockingSize, blockingSizeText } from "@/lib/headline/view/arm/blocking-size";
import { Card } from "@/components/ui/card";

type EdgeConfirmProps = {
  /** Priced headlines of the backtest. */
  n: number;
  /** Headlines the edge check needs. */
  minSample: number;
  checked: boolean;
  onChange: (checked: boolean) => void;
};

/** The user's consent to arm a rule whose edge the guard cannot check: the guard then checks the cost only. */
function EdgeConfirm({ n, minSample, checked, onChange }: EdgeConfirmProps) {
  return (
    <label className="flex items-start gap-2 text-control text-app-ink">
      <input
        type="checkbox"
        className="accent-focus mt-1 size-4 shrink-0 accent-app-accent"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>
        Arm with the cost check only: the edge is not checked (n = {n}, needs {minSample}).
      </span>
    </label>
  );
}

type ArmPanelProps = {
  demoMode: boolean;
  armed: boolean;
  /** Why the rule cannot be armed now. Null when it can. */
  armBlock: string | null;
  /** The rule that was run: the one that is armed, or replayed against a recorded headline. Null when none was. */
  rule: Rule | null;
  busy: boolean;
  /** The edge check of the backtest the rule was run on. Null until that backtest is read. */
  edge: EdgeCheck | null;
  /** The user accepted to arm with the cost check only, as the edge is not checked. */
  edgeConfirmed: boolean;
  onConfirmEdge: (confirmed: boolean) => void;
  /** A headline of the backtest result can be replayed: outside demo mode this needs a result with trades. */
  canReplay: boolean;
  /** The symbol of the token the rule watches. */
  symbol: string;
  pollSeconds: number;
  poll: NewsPollState;
  onArm: () => void;
  onDisarm: () => void;
  onReplay: () => void;
  /** A size the guard calls thin in the pool it measures on, with that pool. Null when the pool is not known. */
  blockingSize: BlockingSize | null;
  /** Where the liquidity of that pool comes from: the backtest's Coingecko pools read. Null until the backtest is read. */
  liquidityProvenance: Provenance | null;
  /** Runs the backtest again with that size. */
  onTryBlocked: () => void;
};

/** Arm the rule that was run, or in demo mode replay a recorded headline through the same guard. */
export function ArmPanel({
  demoMode,
  armed,
  armBlock,
  rule,
  busy,
  edge,
  edgeConfirmed,
  onConfirmEdge,
  canReplay,
  symbol,
  pollSeconds,
  poll,
  onArm,
  onDisarm,
  onReplay,
  blockingSize,
  liquidityProvenance,
  onTryBlocked,
}: ArmPanelProps) {
  return (
    <Card titleId="arm-title">
      <div className="flex items-center gap-2">
        <h2 id="arm-title" className="text-setting-title">
          Arm this rule
        </h2>
        {!demoMode && (armed ? <Badge tone="live">Armed</Badge> : <Badge tone="neutral">Disarmed</Badge>)}
        {demoMode && <Badge tone="neutral">Replay only</Badge>}
      </div>
      <p className="text-control text-app-muted">
        {demoMode
          ? "Demo mode does not poll live news. Replay a recorded headline to see the trigger and the cost guard."
          : `While this page is open, the rule asks for new news every ${pollSeconds} seconds. A match gets a real Jupiter quote and the cost guard; if the guard allows it, your wallet is asked to sign. The app never signs by itself.`}
      </p>
      {rule !== null && (
        <p className="text-control text-app-ink">
          {armed ? "Armed rule" : "Rule to arm"}: {ruleSummary(rule, symbol)}.
        </p>
      )}
      {edge !== null && edge.verdict !== "edge" && (
        <p className={`text-control ${edge.verdict === "no_edge" ? "text-app-warn" : "text-app-muted"}`}>
          {edge.verdict === "no_edge" && "The guard will block every trigger of this rule. "}
          {edgeSentence(edge)}
        </p>
      )}
      <p className="text-control text-app-ink">
        A live arm buys once and then disarms, asks your wallet to approve the swap each time it fires, runs only while
        this tab is open, and never sells. The backtest exits after{" "}
        {rule === null ? "the rule's holding time" : `${rule.holdingMinutes} min`}; a live position stays open until you
        sell it.
      </p>
      {!demoMode && !armed && rule?.side === "buy" && edge?.verdict === "not_checked" && (
        <EdgeConfirm n={edge.n} minSample={edge.minSample} checked={edgeConfirmed} onChange={onConfirmEdge} />
      )}
      <div className="flex flex-wrap items-center gap-3">
        {demoMode ? (
          <Button type="button" variant="primary" disabled={!canReplay || busy} onClick={onReplay}>
            {busy ? "Checking…" : "Replay a recorded headline"}
          </Button>
        ) : armed ? (
          <Button type="button" variant="secondary" onClick={onDisarm}>
            Disarm
          </Button>
        ) : (
          <>
            <Button type="button" variant="primary" disabled={armBlock !== null || busy} onClick={onArm}>
              Arm
            </Button>
            <Button type="button" variant="secondary" disabled={!canReplay || busy} onClick={onReplay}>
              {busy ? "Checking…" : "Replay a past headline"}
            </Button>
          </>
        )}
        {armed && <span className="text-caption text-app-ink">Armed. The rule disarms after one trigger.</span>}
      </div>
      {!armed && (
        <div className="flex flex-col items-start gap-1">
          <Button type="button" variant="secondary" disabled={blockingSize === null || busy} onClick={onTryBlocked}>
            Try a size that blocks
          </Button>
          <p className="text-caption text-app-muted">{blockingSizeText(blockingSize)}</p>
          {blockingSize !== null && liquidityProvenance !== null && (
            <SourceChip
              subject="Pool liquidity"
              provider={PROVIDERS.coingecko}
              provenance={liquidityProvenance}
              detail="liquidity is today's value"
            />
          )}
        </div>
      )}
      {!demoMode && !armed && (
        <Notice size="caption" announce={false}>
          Replay runs one headline of the backtest through the matcher, a real Jupiter quote and the guard. Nothing is
          sent, and no wallet is needed.
        </Notice>
      )}
      {!armed && armBlock !== null && (!demoMode || rule?.side === "sell") && (
        <Notice size="caption" announce={false}>
          {armBlock}
        </Notice>
      )}
      {armed && (
        <div role="status" className="flex flex-col gap-2">
          <ArmedStatus poll={poll} pollSeconds={pollSeconds} minImportance={rule?.minImportance ?? 0} symbol={symbol} />
          {poll.read !== null && <SourceChip subject="News" provider={PROVIDERS.angler} provenance={poll.read} />}
          {poll.after !== null && (
            <p className="text-caption text-app-muted">
              Only news Angler reads after {formatUtcIso(poll.after)} can match; the rule disarms on the first match.
            </p>
          )}
        </div>
      )}
      {armed && poll.truncated && (
        <Notice size="caption">News may be incomplete: Angler has more items in the window than one poll reads.</Notice>
      )}
      {poll.error !== null && (
        <Notice tone="error" size="caption">
          {poll.error} The next poll waits twice as long.
        </Notice>
      )}
    </Card>
  );
}
