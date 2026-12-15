import { parseDecimal } from "../../../shared/money";
import type { ReportRow } from "../../schema/report-schema";
import type { PricedRow } from "./row-types";

export const STATUS_ORDER: Record<ReportRow["status"], number> = {
  priced: 0,
  no_market_price: 1,
  unreliable_market_price: 2,
  invalid_amount: 3,
  multiplier_not_read: 4,
  budget_exhausted: 5,
};

// Plain code-unit order, the same on every machine.
export function compareText(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

function compareRows(a: ReportRow, b: ReportRow): number {
  const byStatus = STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
  if (byStatus !== 0) return byStatus;
  if (a.status === "priced" && b.status === "priced") {
    const byCost = parseDecimal(b.totalCost).cmp(a.totalCost);
    if (byCost !== 0) return byCost;
  }
  return a.swap.timestamp - b.swap.timestamp || compareText(a.swap.txSignature, b.swap.txSignature);
}

/** Priced rows first, the most expensive on top; then the rows without a price, so none is hidden. */
export function sortRows(rows: readonly ReportRow[]): ReportRow[] {
  return [...rows].sort(compareRows);
}

/** The first row of a sorted list, when it cost money. A report where every swap cost nothing or less has none. */
export function mostExpensiveRow(sorted: readonly ReportRow[]): PricedRow | null {
  const first = sorted[0];
  return first?.status === "priced" && parseDecimal(first.totalCost).gt(0) ? first : null;
}
