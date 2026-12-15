import { type EdgeEvidence, edgeIsChecked } from "@/lib/headline/engine/edge";

/**
 * Whether the guard of an armed rule can check its edge. Unchecked when the backtest has fewer priced headlines than the
 * minimum: the guard then has the cost only, and arming waits for the user to accept that.
 */
type EdgeGate = { checked: true } | { checked: false; n: number; minSample: number };

export const EDGE_NOT_CONFIRMED = "Tick the box to arm with the cost check only.";

export function edgeGateOf(evidence: EdgeEvidence): EdgeGate {
  return edgeIsChecked(evidence) ? { checked: true } : { checked: false, n: evidence.n, minSample: evidence.minSample };
}

/** Why arming waits on the edge, or null: the edge is checked, or the user accepted the cost check only. */
export function edgeArmBlock(gate: EdgeGate, confirmed: boolean): string | null {
  return gate.checked || confirmed ? null : EDGE_NOT_CONFIRMED;
}
