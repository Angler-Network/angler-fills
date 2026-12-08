import type { WalletReport } from "@/lib/report/ingest/report-schema";
import { emptyReportText } from "@/lib/report/view/empty-report";
import { mostExpensiveRow, sortRows } from "@/lib/report/view/sort-rows";
import { TOP_TOKENS } from "@/lib/report/view/paging";
import { tokenLabel } from "@/lib/report/view/token-label";
import { SourceLine } from "@/components/ui/source-line";
import { PROVIDERS } from "@/lib/links";
import { LatencySection } from "./latency-section";
import { ReportHeader } from "./report-header";
import { ReportSources } from "./report-sources";
import { ReportSummary } from "./report-summary";
import { SwapTable } from "./swap-table";
import { TotalsBars } from "./totals-bars";

type ReportContentProps = {
  report: WalletReport;
};

export function ReportContent({ report }: ReportContentProps) {
  const rows = sortRows(report.rows);
  const empty = emptyReportText(report);
  if (empty !== null) {
    return (
      <div className="flex flex-col gap-4">
        <ReportHeader report={report} />
        <p role="status" className="rounded-card bg-app-card p-4 text-body">
          {empty}
        </p>
        <SourceLine subject="Wallet trades" provider={PROVIDERS.coingecko} provenance={report.provenance.coingecko} />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <ReportHeader report={report} />
      <ReportSummary totals={report.totals} provenance={report.provenance} />
      <div className="grid gap-4 lg:grid-cols-3">
        <TotalsBars
          title="Cost by token"
          groups={report.totals.byToken}
          labelOf={(address) => tokenLabel(address, report.tokenSymbols)}
          provenance={report.provenance.coingecko}
          limit={TOP_TOKENS}
        />
        <TotalsBars title="Cost by venue" groups={report.totals.byVenue} provenance={report.provenance.coingecko} />
        <TotalsBars title="Cost by day (UTC)" groups={report.totals.byDay} provenance={report.provenance.coingecko} />
      </div>
      <SwapTable
        rows={rows}
        mostExpensive={mostExpensiveRow(rows)}
        provenance={report.provenance}
        network={report.network}
        symbols={report.tokenSymbols}
        transactionsRpcLimited={report.totals.transactionsNetworkFeeRpcLimited}
      />
      <LatencySection latency={report.latency} network={report.network} provenance={report.provenance} />
      <ReportSources sources={report.sources} />
    </div>
  );
}
