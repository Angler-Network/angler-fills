import { Badge } from "@/components/ui/badge";
import { MISSING_LABELS } from "@/lib/report/view/labels";
import type { InvalidAmountRow, UnpricedRow } from "@/lib/report/view/row-types";
import { PRICED_COLUMNS } from "./priced-cells";

type UnpricedCellProps = {
  row: UnpricedRow | InvalidAmountRow;
};

function reason(row: UnpricedRow | InvalidAmountRow): string {
  if (row.status === "invalid_amount") {
    return "Invalid amount: the sold or bought amount is zero, negative or not a number. Left out of the totals.";
  }
  const missing = row.missing.map((side) => MISSING_LABELS[side]).join(", ");
  return `No market price: no usable candle near the swap for the ${missing}. Left out of the totals.`;
}

export function UnpricedCell({ row }: UnpricedCellProps) {
  return (
    <td colSpan={PRICED_COLUMNS} className="px-3 py-2 text-app-muted">
      <Badge tone="warn">{row.status === "invalid_amount" ? "Invalid amount" : "Unpriced"}</Badge>
      <div>{reason(row)}</div>
    </td>
  );
}
