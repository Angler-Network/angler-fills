"use client";

import { useEffect, useState } from "react";
import { reportErrorSchema, walletReportSchema, type WalletReport } from "@/lib/report/ingest/report-schema";

export type ReportState =
  { status: "loading" } | { status: "ready"; report: WalletReport } | { status: "error"; message: string };

type Settled = { wallet: string; state: Exclude<ReportState, { status: "loading" }> };

const REPORT_FAILED = "The report could not be loaded.";
const REPORT_UNREADABLE = "The report came back in a format this app does not understand.";

async function loadReport(wallet: string, signal: AbortSignal): Promise<WalletReport> {
  const response = await fetch(`/api/report/${encodeURIComponent(wallet)}`, { signal });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = reportErrorSchema.safeParse(body);
    throw new Error(error.success ? error.data.message : REPORT_FAILED);
  }
  const parsed = walletReportSchema.safeParse(body);
  if (!parsed.success) throw new Error(REPORT_UNREADABLE);
  return parsed.data;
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
