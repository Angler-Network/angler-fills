import { formatUtcDay } from "@/lib/shared/format-time";
import type { WalletReport } from "@/lib/report/schema/report-schema";
import { TOP_TOKENS } from "@/lib/report/view/paging";
import { tokenLabel } from "@/lib/report/view/summary/token-label";
import { ReportSummary } from "./report-summary";
import { TotalsBars } from "./totals-bars";

type ReportDetailsProps = {
  report: WalletReport;
};

/** The counts of what is left out, and the sums by token, venue and day: for the reader who checks the verdict. */
export function ReportDetails({ report }: ReportDetailsProps) {
  const { totals, provenance } = report;
  return (
    // The details hold cards of their own, so the disclosure is a card-styled row, not a card around cards.
    <details className="group">
      <summary className="cursor-pointer rounded-card border border-app-hairline bg-app-card px-4 py-3 text-setting-title shadow-card">
        Details
      </summary>
      <div className="mt-4 flex flex-col gap-4">
        <ReportSummary totals={totals} provenance={provenance} />
        <div className="grid gap-4 lg:grid-cols-3">
          <TotalsBars
            title="Cost by token"
            groups={totals.byToken}
            labelOf={(address) => tokenLabel(address, report.tokenSymbols)}
            provenance={provenance.coingecko}
            limit={TOP_TOKENS}
          />
          <TotalsBars title="Cost by venue" groups={totals.byVenue} provenance={provenance.coingecko} />
          <TotalsBars
            title="Cost by day (UTC)"
            groups={totals.byDay}
            labelOf={formatUtcDay}
            provenance={provenance.coingecko}
          />
        </div>
      </div>
    </details>
  );
}
