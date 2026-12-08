"use client";

import { useEffect, useState } from "react";
import { getApiJson } from "@/lib/api/read-json";
import { reportErrorSchema, reportUrl, walletReportSchema, type WalletReport } from "@/lib/report/ingest/report-schema";

export type ReportState =
  { status: "loading" } | { status: "ready"; report: WalletReport } | { status: "error"; message: string };

type Settled = { wallet: string; state: Exclude<ReportState, { status: "loading" }> };

const REPORT_FAILED = "The report could not be loaded.";
const REPORT_UNREADABLE = "The report came back in a format this app does not understand.";

/** The report route answers `{ error: <code>, message }`: the text is the message. */
function reportErrorText(body: unknown): string | undefined {
  const error = reportErrorSchema.safeParse(body);
  return error.success ? error.data.message : undefined;
}

function loadReport(wallet: string, signal: AbortSignal): Promise<WalletReport> {
  return getApiJson(reportUrl(wallet), walletReportSchema, signal, {
    failed: REPORT_FAILED,
    unreadable: REPORT_UNREADABLE,
    readError: reportErrorText,
  });
}

/** Fetches the report of one wallet from our own route and validates it. A change of wallet cancels the request. */
export function useWalletReport(wallet: string): ReportState {
  const [settled, setSettled] = useState<Settled | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    loadReport(wallet, controller.signal)
      .then((report) => setSettled({ wallet, state: { status: "ready", report } }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const message = error instanceof Error ? error.message : REPORT_FAILED;
        setSettled({ wallet, state: { status: "error", message } });
      });
    return () => controller.abort();
  }, [wallet]);

  return settled?.wallet === wallet ? settled.state : { status: "loading" };
}
