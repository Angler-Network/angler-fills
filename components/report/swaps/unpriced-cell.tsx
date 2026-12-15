import { Badge } from "@/components/ui/badge";
import { MISSING_LABELS } from "@/lib/report/view/swaps/labels";
import { shortAddress } from "@/lib/solana/tokens";
import { CALL_BUDGET_REACHED } from "@/lib/coingecko/errors";
import type {
  BudgetExhaustedRow,
  InvalidAmountRow,
  UnpricedRow,
  UnreadMultiplierRow,
} from "@/lib/report/view/swaps/row-types";
import { PRICED_COLUMNS } from "./priced-cells";

type UnpricedRows = UnpricedRow | InvalidAmountRow | UnreadMultiplierRow | BudgetExhaustedRow;

type UnpricedCellProps = {
  row: UnpricedRows;
};

const BADGES = {
  budget_exhausted: "Not read",
  invalid_amount: "Invalid amount",
  multiplier_not_read: "Multiplier not read",
  no_market_price: "Unpriced",
};

function reason(row: UnpricedRows): string {
  if (row.status === "budget_exhausted") {
    return `${CALL_BUDGET_REACHED}: the market price of this swap was not read. Left out of the totals.`;
  }
  if (row.status === "invalid_amount") {
    return "Invalid amount: the sold or bought amount is zero, negative or not a number. Left out of the totals.";
  }
  if (row.status === "multiplier_not_read") {
    const mints = row.mints.map(shortAddress).join(", ");
    return `Multiplier not read: the Solana RPC did not serve the mint of ${mints}, so the unit of its amounts is not known and the cost could be off by the multiplier. Left out of the totals. Reload the report to read it.`;
  }
  const missing = row.missing.map((side) => MISSING_LABELS[side]).join(", ");
  return `No market price: no usable candle near the swap for the ${missing}. Left out of the totals.`;
}

export function UnpricedCell({ row }: UnpricedCellProps) {
  return (
    <td colSpan={PRICED_COLUMNS} className="px-3 py-2 text-app-muted">
      <Badge tone="warn">{BADGES[row.status]}</Badge>
      <div>{reason(row)}</div>
    </td>
  );
}
