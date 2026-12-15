import type { BacktestResponse } from "@/lib/headline/schema/api";
import type { GuardEvidence } from "@/lib/headline/engine/edge";
import { quotedSharesOf } from "@/lib/headline/quote-check/quote-check";

/** What an armed rule takes from its backtest to the guard: the edge evidence and the cost a swap met in the live quote. */
export function guardEvidenceOf(response: Pick<BacktestResponse, "result" | "quoteCheck">): GuardEvidence {
  const { quote } = response.quoteCheck;
  return { ...response.result.edge, quotedImpact: quote.status === "read" ? quotedSharesOf(quote).entry : null };
}
