import { formatDecimal } from "@/lib/money";
import { reasonText } from "@/lib/report/view/unreliable-text";
import type { UnreliableRow } from "@/lib/report/view/row-types";
import { BenchmarkLine } from "./benchmark-line";
import { PRICED_COLUMNS } from "./priced-cells";

type UnreliableCellProps = {
  row: UnreliableRow;
};

/** A swap whose market price failed a rule: the reasons and the prices they judged, no cost. */
export function UnreliableCell({ row }: UnreliableCellProps) {
  return (
    <td colSpan={PRICED_COLUMNS} className="px-3 py-2">
      <div className="text-app-down">Market price unreliable. Left out of the totals.</div>
      <ul className="mt-1 list-disc pl-5 text-app-muted">
        {row.reasons.map((reason) => (
          <li key={reason.rule === "stale_price" ? `${reason.rule}-${reason.side}` : reason.rule}>
            {reasonText(reason)}
          </li>
        ))}
      </ul>
      <div className="mt-2 grid gap-3 md:grid-cols-3">
        <div className="tabular-nums">
          <span className="text-app-muted">Fill (sold per bought) </span>
          <span title={row.fillPrice}>{formatDecimal(row.fillPrice)}</span>
        </div>
        <BenchmarkLine label="Sold" benchmark={row.soldBenchmark} swapTimestamp={row.swap.timestamp} />
        <BenchmarkLine label="Bought" benchmark={row.boughtBenchmark} swapTimestamp={row.swap.timestamp} />
      </div>
    </td>
  );
}
