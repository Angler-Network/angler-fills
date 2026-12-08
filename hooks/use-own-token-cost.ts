"use client";

import { type OwnTokenCost, ownTokenCost } from "@/lib/pretrade/own-cost";
import { walletReportSchema } from "@/lib/report/ingest/report-schema";
import { useApiQuery } from "./use-api-query";

/**
 * The connected wallet's own average cost on a token, from its execution report. The report is read once per wallet
 * (the server keeps it for a minute), not once per amount typed. Null when there is no wallet, no history, or the
 * report cannot be read: the card then shows nothing.
 */
export function useOwnTokenCost(wallet: string | null, tokenMint: string): OwnTokenCost | null {
  const report = useApiQuery(wallet === null ? null : `/api/report/${encodeURIComponent(wallet)}`, walletReportSchema);
  return report.status === "ready" ? ownTokenCost(report.data.totals.byToken, tokenMint) : null;
}
