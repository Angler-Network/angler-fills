"use client";

import { LoaderCircle, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { StateFrame } from "@/components/ui/state-frame";
import { useTxReport } from "@/hooks/report/use-tx-report";
import { TxContent } from "./tx-content";
import { TxHeader } from "./tx-header";

type TxReportViewProps = { signature: string; demoMode: boolean };

/** The report of one transaction, read from our own route: loading, the reason it failed, or the report. */
export function TxReportView({ signature, demoMode }: TxReportViewProps) {
  const [attempt, setAttempt] = useState(0);
  const state = useTxReport(signature, attempt);
  return (
    <div className="flex flex-col gap-4">
      <TxHeader signature={signature} demoMode={demoMode} {...(state.status === "ready" && { report: state.report })} />
      {state.status === "loading" && (
        <StateFrame icon={LoaderCircle} title="Reading the transaction">
          The transaction from the Solana RPC, then the market price at its minute from CoinGecko.
        </StateFrame>
      )}
      {state.status === "error" && (
        <StateFrame
          icon={TriangleAlert}
          tone="danger"
          role="alert"
          title="The transaction report could not be loaded"
          action={
            <div className="flex flex-wrap items-center justify-center gap-4">
              <Button type="button" variant="secondary" onClick={() => setAttempt(attempt + 1)}>
                Try again
              </Button>
              <Link href="/report/tx" className="text-control text-app-muted underline underline-offset-2">
                Check another transaction
              </Link>
            </div>
          }
        >
          {state.message}
        </StateFrame>
      )}
      {state.status === "ready" && <TxContent report={state.report} />}
    </div>
  );
}
