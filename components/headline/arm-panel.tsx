import { Button } from "@/components/ui/button";

type ArmPanelProps = {
  demoMode: boolean;
  armed: boolean;
  /** Why the rule cannot be armed now. Null when it can. */
  armBlock: string | null;
  /** Whether a rule has been run: a recorded headline can be replayed against it. */
  hasRule: boolean;
  busy: boolean;
  pollSeconds: number;
  /** Text of the last poll's time, or null before the first. */
  lastPoll: string | null;
  pollError: string | null;
  /** The last poll's pages ran out before the window did. */
  pollTruncated: boolean;
  onArm: () => void;
  onDisarm: () => void;
  onReplay: () => void;
};

/** Arm the rule that was run, or in demo mode replay a recorded headline through the same guard. */
export function ArmPanel({
  demoMode,
  armed,
  armBlock,
  hasRule,
  busy,
  pollSeconds,
  lastPoll,
  pollError,
  pollTruncated,
  onArm,
  onDisarm,
  onReplay,
}: ArmPanelProps) {
  return (
    <section aria-labelledby="arm-title" className="flex flex-col gap-3 rounded-card bg-app-card p-4">
      <h2 id="arm-title" className="text-title">
        Arm this rule
      </h2>
      <p className="text-body text-app-muted">
        {demoMode
          ? "Demo mode does not poll live news. Replay a recorded headline to see the trigger and the cost guard."
          : `While this page is open, the rule asks for new news every ${pollSeconds} seconds. A match gets a real Jupiter quote and the cost guard; if the guard allows it, your wallet is asked to sign. The app never signs by itself.`}
      </p>
      <p className="text-body text-app-ink">Nothing runs when this tab is closed.</p>
      <div className="flex flex-wrap items-center gap-3">
        {demoMode ? (
          <Button type="button" variant="primary" disabled={!hasRule || busy} onClick={onReplay}>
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
        {armed && <span className="text-label text-app-ink">Armed. The rule disarms after one trigger.</span>}
      </div>
      {!demoMode && !armed && armBlock !== null && <p className="text-label text-app-muted">{armBlock}</p>}
      {armed && (
        <p role="status" className="text-label text-app-muted">
          {lastPoll === null ? "Waiting for the first poll…" : `Last poll ${lastPoll}.`}
        </p>
      )}
      {armed && pollTruncated && (
        <p role="status" className="text-label text-app-muted">
          News may be incomplete: Angler has more items in the window than one poll reads.
        </p>
      )}
      {pollError !== null && (
        <p role="alert" className="text-label text-app-down">
          {pollError} The next poll waits twice as long.
        </p>
      )}
    </section>
  );
}
