import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SourceLine } from "@/components/ui/source-line";
import type { NewsPollState } from "@/lib/headline/arm/poll-state";
import { PROVIDERS } from "@/lib/links";
import { formatUtcIso, formatUtcSecond } from "@/lib/report/view/format-time";
import { MS_PER_SECOND } from "@/lib/time";
import { Notice } from "@/components/ui/notice";
import type { Rule } from "@/lib/headline/types";
import { ruleSummary } from "@/lib/headline/view/rule-summary";
import { Card } from "@/components/ui/card";

type ArmPanelProps = {
  demoMode: boolean;
  armed: boolean;
  /** Why the rule cannot be armed now. Null when it can. */
  armBlock: string | null;
  /** The rule that was run: the one that is armed, or replayed against a recorded headline. Null when none was. */
  rule: Rule | null;
  busy: boolean;
  pollSeconds: number;
  poll: NewsPollState;
  onArm: () => void;
  onDisarm: () => void;
  onReplay: () => void;
};

/** Arm the rule that was run, or in demo mode replay a recorded headline through the same guard. */
export function ArmPanel({
  demoMode,
  armed,
  armBlock,
  rule,
  busy,
  pollSeconds,
  poll,
  onArm,
  onDisarm,
  onReplay,
}: ArmPanelProps) {
  return (
    <Card titleId="arm-title">
      <div className="flex items-center gap-2">
        <h2 id="arm-title" className="text-title">
          Arm this rule
        </h2>
        {!demoMode && (armed ? <Badge tone="live">Armed</Badge> : <Badge tone="neutral">Disarmed</Badge>)}
        {demoMode && <Badge tone="neutral">Replay only</Badge>}
      </div>
      <p className="text-body text-app-muted">
        {demoMode
          ? "Demo mode does not poll live news. Replay a recorded headline to see the trigger and the cost guard."
          : `While this page is open, the rule asks for new news every ${pollSeconds} seconds. A match gets a real Jupiter quote and the cost guard; if the guard allows it, your wallet is asked to sign. The app never signs by itself.`}
      </p>
      {rule !== null && (
        <p className="text-body text-app-ink">
          {armed ? "Armed rule" : "Rule to arm"}: {ruleSummary(rule)}.
        </p>
      )}
      <p className="text-body text-app-ink">Nothing runs when this tab is closed.</p>
      <div className="flex flex-wrap items-center gap-3">
        {demoMode ? (
          <Button type="button" variant="primary" disabled={rule === null || busy} onClick={onReplay}>
            {busy ? "Checking…" : "Replay a recorded headline"}
          </Button>
        ) : armed ? (
          <Button type="button" variant="secondary" onClick={onDisarm}>
            Disarm
          </Button>
        ) : (
          <Button type="button" variant="primary" disabled={armBlock !== null || busy} onClick={onArm}>
            Arm
          </Button>
        )}
        {armed && <span className="text-caption text-app-ink">Armed. The rule disarms after one trigger.</span>}
      </div>
      {!demoMode && !armed && armBlock !== null && (
        <Notice size="caption" announce={false}>
          {armBlock}
        </Notice>
      )}
      {armed && (
        <div role="status" className="flex flex-col gap-0.5 text-caption text-app-muted">
          {poll.lastPollAt === null ? (
            <p>Waiting for the first poll…</p>
          ) : (
            <>
              <p>
                {poll.polls} {poll.polls === 1 ? "poll" : "polls"}, the last at{" "}
                {formatUtcSecond(Math.floor(poll.lastPollAt / MS_PER_SECOND))}. No news has matched yet: the rule
                disarms on the first match
                {poll.after === null
                  ? ""
                  : `, and only news Angler ingests after ${formatUtcIso(poll.after)} can match`}
                .
              </p>
              {poll.read !== null && <SourceLine subject="News" provider={PROVIDERS.angler} provenance={poll.read} />}
            </>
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
