import { JsonLink } from "@/components/ui/json-link";
import { ModeBadge } from "@/components/ui/mode-badge";
import { explorerTxUrl } from "@/lib/shared/links";
import { type TxReport, txReportUrl } from "@/lib/report/tx/tx-report-schema";
import { formatUtcSecond } from "@/lib/shared/format-time";

type TxHeaderProps = {
  signature: string;
  demoMode: boolean;
  /** The loaded report: its block time and fee payer. Absent while loading or after a failure. */
  report?: TxReport;
};

/** Which transaction: the frame every figure below is read in. */
export function TxHeader({ signature, demoMode, report }: TxHeaderProps) {
  return (
    <section className="flex flex-col gap-2 rounded-card border border-app-hairline bg-app-card p-4 shadow-card">
      <div className="flex items-center gap-2">
        <h1 className="text-setting-title">Transaction report</h1>
        <ModeBadge demoMode={demoMode} />
      </div>
      <p className="text-control text-app-muted">
        What one swap paid and received, against the market price at that minute, and what it cost in dollars.
      </p>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-control text-app-muted">
        <a
          href={explorerTxUrl(signature)}
          target="_blank"
          rel="noopener noreferrer"
          className="break-all font-mono underline underline-offset-2 hover:text-app-ink"
        >
          {signature}
        </a>
        <JsonLink href={txReportUrl(signature)} subject="transaction report" />
      </p>
      {report !== undefined && (
        <dl className="flex flex-wrap gap-x-6 gap-y-1 text-control">
          <div className="flex gap-2">
            <dt className="text-app-muted">Block time</dt>
            <dd className="tabular-nums">
              {report.blockTime === null ? "unknown" : formatUtcSecond(report.blockTime)}
            </dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-app-muted">Fee payer</dt>
            <dd className="break-all font-mono">{report.feePayer}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-app-muted">Signatures</dt>
            <dd className="tabular-nums">{report.signatureCount ?? "not read"}</dd>
          </div>
        </dl>
      )}
    </section>
  );
}
