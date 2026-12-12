"use client";

import { useState } from "react";
import { useReportProgress } from "@/hooks/use-report-progress";
import { useWalletReport } from "@/hooks/use-wallet-report";
import { ReportContent } from "./report-content";
import { ReportError } from "./report-error";
import { ReportLoading } from "./report-loading";

type ReportViewProps = {
  wallet: string;
  demoMode: boolean;
};

export function ReportView({ wallet, demoMode }: ReportViewProps) {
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
  return <ReportContent report={state.report} />;
}
