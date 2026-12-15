import type { LateEntry } from "@/lib/headline/study/late-entry-schema";
import { lateRowView } from "@/lib/headline/view/study/late-entry-view";

type LateEntryTableProps = {
  late: LateEntry;
  /** The pool whose minute candles priced every row. */
  pool: { name: string; address: string };
};

const HEAD = "px-3 py-2 font-normal";
const CELL = "px-3 py-2 tabular-nums";

/** Every compared headline with its three candles and both gross moves, and the headlines left out: each figure can be redone. */
export function LateEntryTable({ late, pool }: LateEntryTableProps) {
  const lateLabel = `Entry +${late.delayMinutes} min`;
  return (
    <details>
      <summary className="cursor-pointer text-caption text-app-muted">
        Every headline, both entries ({late.compared})
      </summary>
      <p className="mt-2 text-caption text-app-faint">
        Candle start (UTC) and close (USD) from the {pool.name} pool&apos;s minute candles (CoinGecko),{" "}
        <span className="break-all font-mono">{pool.address}</span>. Gross = exit / entry − 1 in the rule&apos;s
        direction, × 10,000. Medians: first eligible close {late.medianAtReceiptBps ?? "none"} bps, late{" "}
        {late.medianLateBps ?? "none"} bps.
      </p>
      <div role="region" aria-label="Both entries, scrolls sideways" tabIndex={0} className="mt-2 overflow-x-auto">
        <table className="w-full text-left text-caption">
          <thead>
            <tr className="text-[11px] font-medium text-app-faint">
              <th scope="col" className={HEAD}>
                Angler news id
              </th>
              <th scope="col" className={HEAD}>
                First eligible close
              </th>
              <th scope="col" className={HEAD}>
                {lateLabel}
              </th>
              <th scope="col" className={HEAD}>
                Exit
              </th>
              <th scope="col" className={HEAD}>
                Gross, first eligible close
              </th>
              <th scope="col" className={HEAD}>
                Gross, {lateLabel.toLowerCase()}
              </th>
            </tr>
          </thead>
          <tbody>
            {late.rows.map(lateRowView).map((row) => (
              <tr key={row.newsId} className="border-t border-app-hairline">
                <th scope="row" className={`${HEAD} font-mono text-app-ink`}>
                  {row.newsId}
                </th>
                <td className={`${CELL} whitespace-nowrap`}>{row.entry}</td>
                <td className={`${CELL} whitespace-nowrap`}>{row.late}</td>
                <td className={`${CELL} whitespace-nowrap`}>{row.exit}</td>
                <td className={CELL}>{row.grossFirstClose}</td>
                <td className={CELL}>{row.grossLate}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {late.excluded.n > 0 && (
        <p className="mt-2 text-caption text-app-faint">
          Left out (Angler news ids):{" "}
          <span className="font-mono">{late.excluded.items.map((item) => item.newsId).join(", ")}</span>
        </p>
      )}
    </details>
  );
}
