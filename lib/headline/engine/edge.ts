import type Decimal from "decimal.js";
import { parseDecimal } from "@/lib/shared/money";
import { spreadOf } from "../study/stats";

/** What the edge check reads: the median move of the rule's headlines after its holding time, and how many headlines it rests on. */
export type EdgeEvidence = {
  /** Headlines with an entry and an exit price. */
  n: number;
  /** Fewer headlines than this and the check is not made: a median of a few is an anecdote. */
  minSample: number;
  /** Median gross move in the direction of the rule's side, in bps. Null with no priced headline. */
  medianMoveBps: string | null;
  holdingMinutes: number;
};

/**
 * What an armed rule takes from its backtest to the guard: the edge evidence, and the share of the size one swap loses
 * in the backtest's live round-trip quote. Null without a quote: the guard then has the trigger's own quote only.
 */
export type GuardEvidence = EdgeEvidence & { quotedImpact: string | null };

export type EdgeVerdict = "edge" | "no_edge" | "not_checked";

/** The evidence and the round-trip cost it is held against. */
export type EdgeCheck = EdgeEvidence & { costBps: string; verdict: EdgeVerdict };

/** The sample is large enough for the edge check to be made. */
export function edgeIsChecked({ n, minSample, medianMoveBps }: EdgeEvidence): boolean {
  return n >= minSample && medianMoveBps !== null;
}

/**
 * The cost of the round trip against the median move: no edge when the cost is above it, and only when the sample is
 * large enough. A rule whose median move is as large as its cost has an edge, as the cost limit lets a cost equal to
 * the limit through.
 */
export function edgeCheck(evidence: EdgeEvidence, costBps: string): EdgeCheck {
  const { medianMoveBps } = evidence;
  const verdict: EdgeVerdict =
    !edgeIsChecked(evidence) || medianMoveBps === null
      ? "not_checked"
      : parseDecimal(costBps).gt(parseDecimal(medianMoveBps))
        ? "no_edge"
        : "edge";
  return { ...evidence, costBps, verdict };
}

/** The evidence of a rule from the gross moves (bps, in the direction of its side) of its priced headlines. */
export function edgeEvidence(moves: readonly Decimal[], minSample: number, holdingMinutes: number): EdgeEvidence {
  const { n, median } = spreadOf(moves);
  return { n, minSample, medianMoveBps: median, holdingMinutes };
}
