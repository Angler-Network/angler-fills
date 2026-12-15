import { reasonText } from "@/lib/report/view/swaps/unreliable-text";
import type { UnreliableRow } from "@/lib/report/view/swaps/row-types";
import { TABLE_COLUMNS } from "./priced-cells";

type UnreliableReasonsProps = {
  row: UnreliableRow;
};

/** The rules the swap's market price failed, under the row that shows its figures. */
export function UnreliableReasons({ row }: UnreliableReasonsProps) {
  return (
    <td colSpan={TABLE_COLUMNS} className="px-3 pb-2">
      <div className="text-app-warn">Market price unreliable. The cost above is not in the totals.</div>
      <ul className="mt-1 list-disc pl-5 text-app-muted">
        {row.reasons.map((reason) => (
          <li key={reason.rule === "stale_price" ? `${reason.rule}-${reason.side}` : reason.rule}>
            {reasonText(reason)}
          </li>
        ))}
      </ul>
    </td>
  );
}
