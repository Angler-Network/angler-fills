import "server-only";
import { IDLE_PROGRESS, type ReportProgress } from "../schema/progress";

/** What `buildWalletReport` tells while it works. Nothing reads it back: the page asks the progress route. */
export type ProgressSink = {
  set(patch: Partial<ReportProgress>): void;
  increment(key: "feesRead" | "swapsPriced"): void;
};

export const NO_PROGRESS: ProgressSink = { set: () => undefined, increment: () => undefined };

const running = new Map<string, ReportProgress>();

/** Starts the progress of a build of the wallet, from `trades`, and returns the sink the build reports to. */
export function trackProgress(wallet: string): ProgressSink {
  running.set(wallet, { ...IDLE_PROGRESS, step: "trades" });
  return {
    set: (patch) => {
      const current = running.get(wallet);
      if (current !== undefined) running.set(wallet, { ...current, ...patch });
    },
    increment: (key) => {
      const current = running.get(wallet);
      if (current !== undefined) running.set(wallet, { ...current, [key]: current[key] + 1 });
    },
  };
}

/** The build is over, whether it finished or failed: the wallet has no progress to show. */
export function finishProgress(wallet: string): void {
  running.delete(wallet);
}

export function readProgress(wallet: string): ReportProgress {
  return running.get(wallet) ?? IDLE_PROGRESS;
}
