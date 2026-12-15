import type { GuardEvidence } from "@/lib/headline/engine/edge";
import type { Rule } from "@/lib/headline/types";
import { edgeArmBlock, edgeGateOf } from "./edge-gate";

const SELL_NOT_ARMED =
  "A sell rule is tested here, not armed: arming would sell from your wallet, which this version does not do. Set the side to buy to arm or replay.";
const CONNECT_WALLET = "Connect a wallet to arm the rule: it asks that wallet to sign.";

/** Why the rule cannot be armed now, or null: the first of a sell, demo mode, no rule, no edge yet, no wallet, the edge gate. */
export function armBlockOf(
  rule: Rule | null,
  edge: GuardEvidence | null,
  demoMode: boolean,
  connected: boolean,
  edgeConfirmed: boolean,
): string | null {
  if (rule?.side === "sell") return SELL_NOT_ARMED;
  if (demoMode) return "Demo mode does not poll live news.";
  if (rule === null) return "Run the backtest first: the rule that was run is the one that is armed.";
  if (edge === null) return "Wait for the backtest to finish: the guard needs its median move.";
  if (!connected) return CONNECT_WALLET;
  return edgeArmBlock(edgeGateOf(edge), edgeConfirmed);
}
