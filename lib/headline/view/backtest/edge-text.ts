import { formatRateParts } from "@/lib/shared/format";
import type { EdgeCheck } from "@/lib/headline/engine/edge";

const bps = (value: string) => formatRateParts(value).basis;

/** The move and the cost the edge check compared, as the sentence that follows "Blocked: no edge." */
export function noEdgeComparison(edge: Pick<EdgeCheck, "costBps" | "medianMoveBps" | "n" | "holdingMinutes">): string {
  const move = edge.medianMoveBps === null ? "none" : bps(edge.medianMoveBps);
  return `Cost ${bps(edge.costBps)} is above the median move of ${move} after ${edge.holdingMinutes} min (n = ${edge.n}).`;
}

/** The verdict of the edge check in one sentence, with the two numbers it compared. */
export function edgeSentence(edge: EdgeCheck): string {
  switch (edge.verdict) {
    case "no_edge":
      return `No edge. ${noEdgeComparison(edge)}`;
    case "edge":
      return `Edge. The median move of ${bps(edge.medianMoveBps ?? "0")} after ${edge.holdingMinutes} min (n = ${edge.n}) is not below the cost of ${bps(edge.costBps)}.`;
    case "not_checked":
      return `Edge not checked: fewer than ${edge.minSample} headlines with a price (n = ${edge.n}).`;
  }
}
