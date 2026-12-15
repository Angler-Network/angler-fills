"use client";

import { type ComponentProps, useState } from "react";
import { useReportProgress } from "@/hooks/report/use-report-progress";
import { useWalletReport } from "@/hooks/report/use-wallet-report";
import { ReportContent } from "./report-content";
import { ReportError } from "./report-error";
import { ReportLoading } from "./report-loading";

type ReportViewProps = {
  wallet: string;
  demoMode: boolean;
  /** An example wallet whose swaps came after headlines, for a report that has none. */
  newsExample: ComponentProps<typeof ReportContent>["newsExample"];
};

export function ReportView({ wallet, demoMode, newsExample }: ReportViewProps) {
  const [attempt, setAttempt] = useState(0);
  const state = useWalletReport(wallet, attempt);
  const progress = useReportProgress(wallet, state.status === "loading");

  if (state.status === "loading") {
    return <ReportLoading wallet={wallet} demoMode={demoMode} progress={progress} />;
  }
  if (state.status === "error") {
    return (
      <ReportError
        wallet={wallet}
        demoMode={demoMode}
        message={state.message}
        retryAt={state.retryAt}
        onRetry={() => setAttempt(attempt + 1)}
      />
    );
  }
  return <ReportContent report={state.report} newsExample={newsExample} />;
}
