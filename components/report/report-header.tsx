import { CoingeckoAttribution } from "@/components/ui/attribution";
import type { WalletReport } from "@/lib/report/ingest/report-schema";
import { formatUtcIso } from "@/lib/report/view/format-time";
import { MODE_LABELS } from "@/lib/report/view/labels";

type ReportHeaderProps = {
  report: WalletReport;
};

/** Which wallet, which window, and when the market data was read: the frame every figure below is read in. */
export function ReportHeader({ report }: ReportHeaderProps) {
  const dataLabel = report.mode === "demo" ? "Fixtures recorded" : "Prices and liquidity read";
  return (
    <section className="flex flex-col gap-2 rounded-card bg-app-card p-4">
      <h1 className="text-title">Execution report</h1>
      <p className="text-body text-app-muted">
        How each swap of this wallet went: the fill price against the market price at that minute, and what slippage and
        fees cost in dollars.
      </p>
      <p className="break-all font-mono text-body text-app-muted">{report.wallet}</p>
      <dl className="flex flex-wrap gap-x-6 gap-y-1 text-body">
        <div className="flex gap-2">
          <dt className="text-app-muted">Mode</dt>
          <dd>{MODE_LABELS[report.mode]}</dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-app-muted">Window</dt>
          <dd className="tabular-nums">
            {formatUtcIso(report.window.from)} to {formatUtcIso(report.window.to)}
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-app-muted">{dataLabel}</dt>
          <dd className="tabular-nums">{formatUtcIso(report.dataAsOf)}</dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-app-muted">Trades</dt>
          <dd className="tabular-nums">
            {report.counts.tradesRead} read, {report.counts.swaps} in the report
          </dd>
        </div>
      </dl>
      {report.counts.truncated && (
        <p role="status" className="text-body text-app-down">
          This wallet has more trades in the window than one report reads. The figures cover only the swaps read.
        </p>
      )}
      <CoingeckoAttribution subject="Market prices, pool candles and pool liquidity" />
    </section>
  );
}
