"use client";

import { useWalletReport } from "@/hooks/use-wallet-report";
import { ReportContent } from "./report-content";

type ReportViewProps = {
  wallet: string;
};

export function ReportView({ wallet }: ReportViewProps) {
  const state = useWalletReport(wallet);

  if (state.status === "loading") {
    return (
      <p role="status" className="rounded-card bg-app-card p-4 text-body text-app-muted">
        Reading the wallet&apos;s swaps and pricing each one against the market. This can take a minute.
      </p>
    );
  }
  if (state.status === "error") {
    return (
      <p role="alert" className="rounded-card bg-app-card p-4 text-body text-app-down">
        {state.message}
      </p>
    );
  }
  return <ReportContent report={state.report} />;
}
