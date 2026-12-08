import type { ReportRow } from "@/lib/report/ingest/report-schema";
import { AmountCell } from "./amount-cell";
import { PricedCells } from "./priced-cells";
import { TransactionCell } from "./transaction-cell";
import { UnpricedCell } from "./unpriced-cell";
import { UnreliableCell } from "./unreliable-cell";

type SwapTableProps = {
  /** Sorted by the caller. */
  rows: readonly ReportRow[];
  mostExpensive: ReportRow | null;
};

const HEADINGS = [
  "Transaction",
  "Sold",
  "Bought",
  "Fill price",
  "Market price used",
  "Network fee",
  "Cost",
  "Thin liquidity",
] as const;

function RowCells({ row }: { row: ReportRow }) {
  switch (row.status) {
    case "priced":
      return <PricedCells row={row} />;
    case "unreliable_market_price":
      return <UnreliableCell row={row} />;
    default:
      return <UnpricedCell row={row} />;
  }
}

/** Every swap with the inputs of its cost, so a reader can redo the figure from the row. */
export function SwapTable({ rows, mostExpensive }: SwapTableProps) {
  return (
    <section aria-labelledby="swaps-title" className="rounded-card bg-app-card p-4">
      <h2 id="swaps-title" className="mb-3 text-title">
        Swaps, most expensive first
      </h2>
      {rows.length === 0 ? (
        <p className="text-body text-app-muted">This wallet has no swaps in the window.</p>
      ) : (
        <div className="overflow-x-auto">
          <table aria-labelledby="swaps-title" className="w-full min-w-[72rem] text-left text-body">
            <thead>
              <tr className="text-label text-app-muted">
                {HEADINGS.map((heading) => (
                  <th key={heading} scope="col" className="px-3 py-2 font-normal">
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr
                  key={`${row.swap.txSignature}-${index}`}
                  className={`border-t border-app-hairline align-top ${row === mostExpensive ? "bg-app-selected" : ""}`}
                >
                  <TransactionCell swap={row.swap} mostExpensive={row === mostExpensive} />
                  <AmountCell side={row.swap.sold} />
                  <AmountCell side={row.swap.bought} />
                  <RowCells row={row} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
