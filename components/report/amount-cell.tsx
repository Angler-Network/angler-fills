import { shortAddress } from "@/lib/solana/tokens";
import { formatAmount } from "@/lib/report/view/display";
import type { RowSwap } from "@/lib/report/view/row-types";

type AmountCellProps = {
  side: RowSwap["sold"];
  /** The swap's scaled token, when it has one: this cell says what unit its amount is in. */
  scaledUi: RowSwap["scaledUi"];
};

const UNIT_NOTE = {
  converted: "wallet units, raw x",
  converted_assumed: "wallet units, assumed raw x",
  already_ui: "wallet units, multiplier",
} as const;

export function AmountCell({ side, scaledUi }: AmountCellProps) {
  const shown = formatAmount(side.amount);
  return (
    <td className="px-3 py-2">
      <div className="tabular-nums">{shown}</div>
      {shown !== side.amount && <div className="break-all font-mono text-label text-app-faint">{side.amount}</div>}
      {scaledUi?.mint === side.address && (
        <div className="text-label text-app-muted">{`${UNIT_NOTE[scaledUi.unit]} ${scaledUi.multiplier}`}</div>
      )}
      <div className="font-mono text-label text-app-muted" title={side.address}>
        {shortAddress(side.address)}
      </div>
    </td>
  );
}
