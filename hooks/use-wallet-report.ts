"use client";

import { useEffect, useState } from "react";
import { getApiJson, RateLimitedError } from "@/lib/api/read-json";
import { MS_PER_SECOND } from "@/lib/time";
import { reportErrorText, reportUrl, walletReportSchema, type WalletReport } from "@/lib/report/ingest/report-schema";

export type ReportState =
  | { status: "loading" }
  | { status: "ready"; report: WalletReport }
  /** `retryAt` (ms since the epoch) is when the page asks again on its own, once, after a 429 that said when to come back. */
  | { status: "error"; message: string; retryAt?: number };

type Settled = { key: string; state: Exclude<ReportState, { status: "loading" }> };

/** While the server reads the missing fees in the background, the page asks for the report this often. The answer comes from memory. */
const FILL_POLL_SECONDS = 5;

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
 * `attempt` asks again for the same wallet. A 429 that says when to come back is asked again once, at that time.
 * A report whose missing fees the server is still reading (`feesFilling`) is asked for again every few seconds and
 * replaced by each better one, with no loading state in between; a failed ask is tried again at the next turn.
 */
export function useWalletReport(wallet: string, attempt = 0): ReportState {
  const [settled, setSettled] = useState<Settled | null>(null);
  // The wallet and attempt the one automatic retry was used for: another wallet, or a press of "Try again", has its own.
  const base = `${attempt} ${wallet}`;
  const [retriedFor, setRetriedFor] = useState<string | null>(null);
  const retried = retriedFor === base;
  const key = retried ? `${base} again` : base;

  useEffect(() => {
    const controller = new AbortController();
    loadReport(wallet, controller.signal)
      .then((report) => setSettled({ key, state: { status: "ready", report } }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const message = error instanceof Error ? error.message : REPORT_FAILED;
        const retryAt =
          error instanceof RateLimitedError && !retried
            ? Date.now() + error.retryAfterSeconds * MS_PER_SECOND
            : undefined;
        setSettled({ key, state: { status: "error", message, ...(retryAt !== undefined && { retryAt }) } });
      });
    return () => controller.abort();
  }, [wallet, key, retried]);

  const state = settled?.key === key ? settled.state : null;
  const retryAt = state?.status === "error" ? state.retryAt : undefined;
  useEffect(() => {
    if (retryAt === undefined) return;
    const timer = setTimeout(() => setRetriedFor(base), Math.max(0, retryAt - Date.now()));
    return () => clearTimeout(timer);
  }, [retryAt, base]);

  const filling = state?.status === "ready" && state.report.feesFilling;
  const [polls, setPolls] = useState(0);
  useEffect(() => {
    if (!filling) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      loadReport(wallet, controller.signal)
        .then((report) => setSettled({ key, state: { status: "ready", report } }))
        .catch(() => undefined)
        .finally(() => !controller.signal.aborted && setPolls((count) => count + 1));
    }, FILL_POLL_SECONDS * MS_PER_SECOND);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [filling, polls, wallet, key]);

  return state ?? { status: "loading" };
}
