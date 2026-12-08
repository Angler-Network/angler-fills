import type { WalletReport } from "@/lib/report/ingest/report-schema";

export type OwnTokenCost = {
  /** Total cost over total value in of the wallet's swaps in this token, as in the report's totals by token. */
  costBps: string;
  swaps: number;
};

/** The wallet's own past cost on one token, or null when its report has no priced swap in that token. */
export function ownTokenCost(byToken: WalletReport["totals"]["byToken"], tokenMint: string): OwnTokenCost | null {
  const totals = byToken.find((entry) => entry.key === tokenMint);
  return totals === undefined || totals.swaps === 0 ? null : { costBps: totals.costBps, swaps: totals.swaps };
}
