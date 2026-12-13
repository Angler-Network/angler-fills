import Link from "next/link";
import { JsonLink } from "@/components/ui/json-link";
import { ModeBadge } from "@/components/ui/mode-badge";
import type { WalletReport } from "@/lib/report/ingest/report-schema";
import { reportUrl } from "@/lib/report/ingest/report-schema";
import { formatUtcIso } from "@/lib/report/view/format-time";

type ReportHeaderProps = {
  report: WalletReport;
};

/** Which wallet and which window: the frame every figure below is read in. Each group of figures names its own source. */
export function ReportHeader({ report }: ReportHeaderProps) {
  return (
    <section className="flex flex-col gap-2 rounded-card border border-app-hairline bg-app-card shadow-card p-4">
      <div className="flex items-center gap-2">
        <h1 className="text-setting-title">Execution report</h1>
        <ModeBadge demoMode={report.mode === "demo"} />
      </div>
      <p className="text-control text-app-muted">
        How each swap of this wallet went: the fill price against the market price at that minute, and what slippage and
        fees cost in dollars.
      </p>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-control text-app-muted">
        <span className="break-all font-mono">{report.wallet}</span>
        <JsonLink href={reportUrl(report.wallet)} subject="report" />
        <Link href="/report/tx" className="text-caption underline underline-offset-2 hover:text-app-ink">
          Check one transaction
        </Link>
      </p>
      <dl className="flex flex-wrap gap-x-6 gap-y-1 text-control">
        <div className="flex gap-2">
          <dt className="text-app-muted">Window</dt>
          <dd className="tabular-nums">
            {formatUtcIso(report.window.from)} to {formatUtcIso(report.window.to)}
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-app-muted">Trades</dt>
          <dd className="tabular-nums">
            {report.counts.tradesRead} read, {report.counts.swaps} in the report
          </dd>
        </div>
      </dl>
    </section>
  );
}
