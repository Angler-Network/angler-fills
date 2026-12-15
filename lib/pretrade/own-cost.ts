import type { Provenance } from "@/lib/shared/provenance";
import type { WalletReport } from "@/lib/report/schema/report-schema";
import { tokenOf } from "@/lib/report/math/totals";

export type OwnTokenCost = {
  /** Total cost over total value in of the wallet's swaps in this token, as in the report's totals by token. */
  costBps: string;
  swaps: number;
};

type ReportRead = Pick<Provenance, "readAt" | "mode">;

/** Which wallets have a report: any in live mode, in demo mode only the recorded demo wallet (null when there is none). */
export type ReportScope = { demo: false } | { demo: true; wallet: string | null };

/** Whether the wallet's report can be read at all: a request for another wallet in demo mode can only fail. */
export function hasReport(scope: ReportScope, wallet: string): boolean {
  return !scope.demo || scope.wallet === wallet;
}

/** Why the card has, or has not, the wallet's own cost on the token. Every state says what it is. */
export type OwnCostState =
  | { status: "not_applicable" }
  | { status: "no_wallet" }
  | { status: "demo_no_report" }
  | { status: "loading" }
  | { status: "error"; message: string }
  /**
   * The report holds no priced swap of this token. `window` is the span of the report. `unpriced` counts the token's
   * swaps that are in the report but not in its totals (no market price, an unreliable one, an invalid amount).
   */
  | { status: "none"; window: { from: string; to: string }; unpriced: number; read: ReportRead }
  | { status: "ready"; own: OwnTokenCost; read: ReportRead };

/** The wallet's own past cost on one token, or null when its report has no priced swap in that token. */
export function ownTokenCost(byToken: WalletReport["totals"]["byToken"], tokenMint: string): OwnTokenCost | null {
  const totals = byToken.find((entry) => entry.key === tokenMint);
  return totals === undefined || totals.swaps === 0 ? null : { costBps: totals.costBps, swaps: totals.swaps };
}

/** What a loaded report says about one token: its average cost, or that it holds no priced swap of it. */
export function ownCostFromReport(
  report: Pick<WalletReport, "dataAsOf" | "mode" | "window" | "rows"> & {
    totals: Pick<WalletReport["totals"], "byToken">;
  },
  tokenMint: string,
  quoteAssets: ReadonlySet<string>,
): OwnCostState {
  const read = { readAt: report.dataAsOf, mode: report.mode };
  const own = ownTokenCost(report.totals.byToken, tokenMint);
  if (own !== null) return { status: "ready", own, read };
  const unpriced = report.rows.filter(
    (row) => row.status !== "priced" && tokenOf(row.swap, quoteAssets) === tokenMint,
  ).length;
  return { status: "none", window: report.window, unpriced, read };
}
