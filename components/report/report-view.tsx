"use client";

import { useState } from "react";
import { useWalletReport } from "@/hooks/use-wallet-report";
import { ReportContent } from "./report-content";
import { ReportError } from "./report-error";
import { Notice } from "@/components/ui/notice";

type ReportViewProps = {
  wallet: string;
  demoMode: boolean;
};

export function ReportView({ wallet, demoMode }: ReportViewProps) {
  const [attempt, setAttempt] = useState(0);
  const state = useWalletReport(wallet, attempt);

  if (state.status === "loading") {
    return (
      <Notice boxed>
        Reading the wallet&apos;s swaps and pricing each one against the market. This can take a minute.
      </Notice>
    );
  }
  if (state.status === "error") {
    return (
      <ReportError
        wallet={wallet}
        demoMode={demoMode}
        message={state.message}
        onRetry={() => setAttempt(attempt + 1)}
      />
    );
  }
  return <ReportContent report={state.report} />;
}
