"use client";

import { useEffect, useState } from "react";
import { getApiJson } from "@/lib/api/read-json";
import { reportErrorText, reportUrl, walletReportSchema, type WalletReport } from "@/lib/report/ingest/report-schema";

export type ReportState =
  { status: "loading" } | { status: "ready"; report: WalletReport } | { status: "error"; message: string };

type Settled = { key: string; state: Exclude<ReportState, { status: "loading" }> };

const REPORT_FAILED = "The server did not say why. Try again in a moment.";
const REPORT_UNREADABLE = "The report came back in a format this app does not understand.";

function loadReport(wallet: string, signal: AbortSignal): Promise<WalletReport> {
  return getApiJson(reportUrl(wallet), walletReportSchema, signal, {
    failed: REPORT_FAILED,
    unreadable: REPORT_UNREADABLE,
    readError: reportErrorText,
  });
}

/**
 * Fetches the report of one wallet from our own route and validates it. A change of wallet cancels the request. A new
 * `attempt` asks again for the same wallet.
 */
export function useWalletReport(wallet: string, attempt = 0): ReportState {
  const [settled, setSettled] = useState<Settled | null>(null);
  const key = `${attempt} ${wallet}`;

  useEffect(() => {
    const controller = new AbortController();
    loadReport(wallet, controller.signal)
      .then((report) => setSettled({ key, state: { status: "ready", report } }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const message = error instanceof Error ? error.message : REPORT_FAILED;
        setSettled({ key, state: { status: "error", message } });
      });
    return () => controller.abort();
  }, [wallet, key]);

  return settled?.key === key ? settled.state : { status: "loading" };
}
