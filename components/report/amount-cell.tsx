import { shortAddress } from "@/lib/solana/tokens";
import { formatAmount } from "@/lib/report/view/display";
import type { RowSwap } from "@/lib/report/view/row-types";

type AmountCellProps = {
  side: RowSwap["sold"];
};

export function AmountCell({ side }: AmountCellProps) {
  const shown = formatAmount(side.amount);
  return (
    <td className="px-3 py-2">
      <div className="tabular-nums">{shown}</div>
      {shown !== side.amount && <div className="break-all font-mono text-label text-app-faint">{side.amount}</div>}
      <div className="font-mono text-label text-app-muted" title={side.address}>
        {shortAddress(side.address)}
      </div>
    </td>
  );
}
