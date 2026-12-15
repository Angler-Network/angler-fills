import { formatInteger } from "@/lib/shared/format";
import { CircleSlash, Repeat, SearchX } from "lucide-react";
import Link from "next/link";
import { StateFrame } from "@/components/ui/state-frame";
import type { TxReport } from "@/lib/report/tx/tx-report-schema";
import { changeLines, unpricedText } from "@/lib/report/tx/tx-view";
import { CostLevelsProvider } from "../cost-levels";
import { TxCost } from "./tx-cost";
import { TxLegs } from "./tx-legs";

const backLink = (
  <Link href="/report/tx" className="text-control text-app-muted underline underline-offset-2">
    Check another transaction
  </Link>
);

/** The body of a loaded transaction report: the swap and its cost, or why there is none. */
export function TxContent({ report }: { report: TxReport }) {
  const { outcome } = report;
  if (outcome.kind === "failed") {
    return (
      <StateFrame icon={CircleSlash} title="The transaction failed on chain" action={backLink}>
        It paid its network fee of {formatInteger(Number(report.networkFee.lamports))} lamports and swapped nothing.
      </StateFrame>
    );
  }
  if (outcome.kind === "not_swap") {
    const lines = changeLines(outcome.changes);
    return (
      <StateFrame icon={Repeat} title="This transaction is not a swap" action={backLink}>
        No signer paid one token and received another.{" "}
        {lines.length === 0
          ? "No signer's balance changed beside the fee."
          : `What the signers' balances did: ${lines.join("; ")}.`}
      </StateFrame>
    );
  }
  const { pricing } = outcome;
  const unpriced = unpricedText(pricing, report.tokenSymbols);
  return (
    <CostLevelsProvider levels={report.costLevels}>
      <TxLegs
        signature={report.signature}
        feeLamports={Number(report.networkFee.lamports)}
        outcome={outcome}
        symbols={report.tokenSymbols}
        feePayer={report.feePayer}
        provenance={report.provenance.solana}
      />
      {pricing.status === "priced" || pricing.status === "unreliable_market_price" ? (
        <TxCost report={report} outcome={outcome} row={pricing} />
      ) : (
        unpriced !== null && (
          <StateFrame icon={SearchX} title={unpriced.title} action={backLink}>
            {unpriced.text}
          </StateFrame>
        )
      )}
    </CostLevelsProvider>
  );
}
