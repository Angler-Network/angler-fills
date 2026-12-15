"use client";

import { useEffect, useState } from "react";
import { getApiJson } from "@/lib/api/read-json";
import { type TxReport, txReportSchema, txReportUrl } from "@/lib/report/tx/tx-report-schema";

export type TxReportState =
  { status: "loading" } | { status: "ready"; report: TxReport } | { status: "error"; message: string };

type Settled = { key: string; state: Exclude<TxReportState, { status: "loading" }> };

const FAILED = "The server did not say why. Try again in a moment.";
const UNREADABLE = "The transaction report came back in a format this app does not understand.";

/** Fetches the report of one transaction from our own route and validates it. A new `attempt` asks again. */
export function useTxReport(signature: string, attempt = 0): TxReportState {
  const [settled, setSettled] = useState<Settled | null>(null);
  const key = `${attempt} ${signature}`;

  useEffect(() => {
    const controller = new AbortController();
    getApiJson(txReportUrl(signature), txReportSchema, controller.signal, { failed: FAILED, unreadable: UNREADABLE })
      .then((report) => setSettled({ key, state: { status: "ready", report } }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const message = error instanceof Error ? error.message : FAILED;
        setSettled({ key, state: { status: "error", message } });
      });
    return () => controller.abort();
  }, [signature, key]);

  return settled?.key === key ? settled.state : { status: "loading" };
}
