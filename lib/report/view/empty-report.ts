import type { WalletReport } from "@/lib/report/schema/report-schema";
import { formatUtcIso } from "../../shared/format-time";

/** The one sentence for a report with no swap: zero tiles and empty tables would read as a result. Null when there are swaps. */
export function emptyReportText(report: Pick<WalletReport, "rows" | "window" | "totals">): string | null {
  if (report.rows.length > 0) return null;
  const { from, to } = report.window;
  const base = `No swaps found for this wallet between ${formatUtcIso(from)} and ${formatUtcIso(to)}.`;
  const { excludedAnomalous } = report.totals;
  if (excludedAnomalous === 0) return base;
  return `${base} Coingecko flags ${excludedAnomalous} ${excludedAnomalous === 1 ? "trade" : "trades"} of this wallet as anomalous; they are not in the report.`;
}
