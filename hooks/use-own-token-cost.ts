"use client";

import { hasReport, type OwnCostState, ownCostFromReport, type ReportScope } from "@/lib/pretrade/own-cost";
import { reportErrorText, reportUrl, walletReportSchema } from "@/lib/report/ingest/report-schema";
import { useApiQuery } from "./use-api-query";

/**
 * The connected wallet's own average cost on a token, from its execution report. The report is read once per wallet
 * (the server keeps it for a minute), not once per amount typed. `applicable` is false for a quote asset: the report
 * counts a swap under its other side, so its totals for USDC or SOL are another token's.
 */
export function useOwnTokenCost(
  wallet: string | null,
  tokenMint: string,
  quoteAssets: readonly string[],
  applicable: boolean,
  scope: ReportScope,
): OwnCostState {
  const readable = applicable && wallet !== null && hasReport(scope, wallet);
  const report = useApiQuery(readable ? reportUrl(wallet) : null, walletReportSchema, 0, reportErrorText);
  if (!applicable) return { status: "not_applicable" };
  if (wallet === null) return { status: "no_wallet" };
  if (!readable) return { status: "demo_no_report" };
  if (report.status === "error") return { status: "error", message: report.message };
  if (report.status !== "ready") return { status: "loading" };
  return ownCostFromReport(report.data, tokenMint, new Set(quoteAssets));
}
