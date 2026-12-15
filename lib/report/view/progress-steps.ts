import { formatCount } from "@/lib/shared/format";
import type { ReportProgress } from "../schema/progress";

export type ProgressStep = {
  id: "trades" | "fees" | "market" | "news";
  label: string;
  state: "done" | "active" | "pending";
  /** A count of work that happened. Null where the step has none to give. */
  detail: string | null;
};

const ORDER = ["trades", "fees", "market", "news"] as const;

function detailOf(id: ProgressStep["id"], progress: ReportProgress, state: ProgressStep["state"]): string | null {
  if (state === "pending") return null;
  switch (id) {
    case "trades":
      return progress.tradesRead === null ? null : `${formatCount(progress.tradesRead, "swap")} read`;
    case "fees":
      return progress.feesTotal === null
        ? null
        : `${progress.feesRead} of ${formatCount(progress.feesTotal, "transaction")}`;
    case "market":
      return progress.tradesRead === null
        ? null
        : `${progress.swapsPriced} of ${formatCount(progress.tradesRead, "swap")}`;
    case "news":
      return null;
  }
}

const LABELS: Record<ProgressStep["id"], string> = {
  trades: "Reading the wallet's trades",
  fees: "Reading network fees",
  market: "Pricing each swap against the market",
  news: "Matching news to the swaps",
};

/**
 * The steps of a build and where each stands. A step is `done` only after the build moved past it, and `active` only
 * while the build is in it. Without an answer, or with no build running, none is active and none has a count.
 */
export function progressSteps(progress: ReportProgress | null): ProgressStep[] {
  const current = progress === null || progress.step === "idle" ? -1 : ORDER.indexOf(progress.step);
  return ORDER.map((id, index) => {
    const state = index < current ? "done" : index === current ? "active" : "pending";
    return { id, label: LABELS[id], state, detail: progress === null ? null : detailOf(id, progress, state) };
  });
}

/** The one line that names the work in hand, for a reader who does not see the list. */
export function progressLine(steps: readonly ProgressStep[]): string {
  const active = steps.find((step) => step.state === "active");
  if (active === undefined) return "Waiting for the server to start the report.";
  return active.detail === null ? active.label : `${active.label}: ${active.detail}`;
}
