import { Inbox } from "lucide-react";
import { StateFrame } from "@/components/ui/state-frame";
import type { ComponentProps } from "react";
import type { WalletReport } from "@/lib/report/schema/report-schema";
import { emptyReportText } from "@/lib/report/view/empty-report";
import { mostExpensiveRow, sortRows } from "@/lib/report/view/swaps/sort-rows";
import { SourceChip } from "@/components/ui/source-chip";
import { PROVIDERS } from "@/lib/shared/links";
import { LatencySection } from "../latency/latency-section";
import { ReportHeader } from "../summary/report-header";
import { ReportSources } from "../summary/report-sources";
import { ReportDetails } from "../summary/report-details";
import { SwapTable } from "../swaps/swap-table";
import { VerdictBlock } from "../summary/verdict-block";
import { PoolTable } from "../summary/pool-table";
import { CostLevelsProvider } from "../cost-levels";

type ReportContentProps = {
  report: WalletReport;
  newsExample: ComponentProps<typeof LatencySection>["newsExample"];
};

export function ReportContent({ report, newsExample }: ReportContentProps) {
  const rows = sortRows(report.rows);
  const mostExpensive = mostExpensiveRow(rows);
  const empty = emptyReportText(report);
  if (empty !== null) {
    return (
      <div className="flex flex-col gap-4">
        <ReportHeader report={report} />
        <StateFrame icon={Inbox} title="No swaps to report">
          {empty}
        </StateFrame>
        <SourceChip subject="Wallet trades" provider={PROVIDERS.coingecko} provenance={report.provenance.coingecko} />
      </div>
    );
  }
  return (
    <CostLevelsProvider levels={report.costLevels}>
      <div className="flex flex-col gap-4">
        <ReportHeader report={report} />
        <VerdictBlock report={report} mostExpensive={mostExpensive} />
        <PoolTable
          pools={report.totals.byPool}
          symbols={report.tokenSymbols}
          network={report.network}
          provenance={report.provenance.coingecko}
        />
        <SwapTable
          rows={rows}
          mostExpensive={mostExpensive}
          provenance={report.provenance}
          network={report.network}
          symbols={report.tokenSymbols}
          transactionsRpcLimited={report.totals.transactionsNetworkFeeRpcLimited}
        />
        <ReportDetails report={report} />
        <LatencySection
          latency={report.latency}
          network={report.network}
          provenance={report.provenance}
          newsExample={newsExample}
        />
        <ReportSources sources={report.sources} />
      </div>
    </CostLevelsProvider>
  );
}
