"use client";

import { useEffect, useState } from "react";
import { getApiJson } from "@/lib/api/read-json";
import { reportProgressSchema, reportProgressUrl, type ReportProgress } from "@/lib/report/schema/progress";
import { MS_PER_SECOND } from "@/lib/shared/time";

/** How often a waiting page asks how far the build is. The answer is a lookup in memory. */
const PROGRESS_POLL_SECONDS = 1;

const TEXTS = { failed: "The progress could not be read.", unreadable: "The progress could not be read." };

/**
 * Where the build of a wallet's report stands, asked every second while `active` and the tab is visible. Null until
 * the first answer. A failed ask keeps the last answer: the page has the report to wait for, not this.
 */
export function useReportProgress(wallet: string, active: boolean): ReportProgress | null {
  const [seen, setSeen] = useState<{ wallet: string; progress: ReportProgress } | null>(null);

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ask = () => {
      if (document.visibilityState !== "visible") {
        timer = setTimeout(ask, PROGRESS_POLL_SECONDS * MS_PER_SECOND);
        return;
      }
      getApiJson(reportProgressUrl(wallet), reportProgressSchema, controller.signal, TEXTS)
        .then((progress) => setSeen({ wallet, progress }))
        .catch(() => undefined)
        .finally(() => {
          if (!controller.signal.aborted) timer = setTimeout(ask, PROGRESS_POLL_SECONDS * MS_PER_SECOND);
        });
    };
    ask();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [wallet, active]);

  return seen?.wallet === wallet ? seen.progress : null;
}
