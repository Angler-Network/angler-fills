"use client";

import { useWalletReport } from "@/hooks/use-wallet-report";
import { ReportContent } from "./report-content";
import { Notice } from "@/components/ui/notice";

type ReportViewProps = {
  wallet: string;
};

export function ReportView({ wallet }: ReportViewProps) {
  const state = useWalletReport(wallet);

  if (state.status === "loading") {
    return (
      <Notice boxed>
        Reading the wallet&apos;s swaps and pricing each one against the market. This can take a minute.
      </Notice>
    );
  }
  if (state.status === "error") {
    return (
      <Notice tone="error" boxed>
        {state.message}
      </Notice>
    );
  }
  return <ReportContent report={state.report} />;
}
