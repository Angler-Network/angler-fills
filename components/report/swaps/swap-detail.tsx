import { Fragment } from "react";
import { DataTable, DATA_ROW } from "@/components/ui/data-table";
import type { ReportRow, WalletReport } from "@/lib/report/schema/report-schema";
import { reasonText } from "@/lib/report/view/swaps/unreliable-text";
import type { UnreliableRow } from "@/lib/report/view/swaps/row-types";
import { AmountCell } from "./amount-cell";
import { ExpectedRealizedRow } from "./expected-realized-row";
import { PricedCells, TABLE_COLUMNS } from "./priced-cells";
import { TransactionCell } from "./transaction-cell";
import { UnpricedCell } from "./unpriced-cell";

const HEADINGS = [
  "Transaction (UTC)",
  "Sold (amount)",
  "Bought (amount)",
  "Fill price (sold per bought)",
  "Market price used (USD)",
  "Network fee (USD)",
  "Cost (USD, bps)",
  "Thin liquidity (share of pool)",
] as const;

type UnreliableReasonsProps = {
  row: UnreliableRow;
};

/** The rules the swap's market price failed, under the row that shows its figures. */
function UnreliableReasons({ row }: UnreliableReasonsProps) {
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

type SwapDetailProps = {
  legs: readonly ReportRow[];
  /** The leg to label as the most expensive swap of the wallet, if it is among these. */
  mostExpensive: ReportRow | null;
  network: string;
  symbols: WalletReport["tokenSymbols"];
  label: string;
  /** False where the page shows the comparison of a swap made in this app elsewhere (the transaction check). */
  showExpected?: boolean;
};

/** Every input of the cost of one swap, or of each leg of a transaction, so a reader can redo the figure from the row. */
export function SwapDetail({ legs, mostExpensive, network, symbols, label, showExpected = true }: SwapDetailProps) {
  return (
    <DataTable scrollLabel="Swap inputs, scrolls sideways" label={label} headings={HEADINGS}>
      {legs.map((row, index) => (
        <Fragment key={`${row.swap.txSignature}-${index}`}>
          <tr className={DATA_ROW}>
            <TransactionCell swap={row.swap} network={network} mostExpensive={row === mostExpensive} />
            <AmountCell side={row.swap.sold} symbol={symbols[row.swap.sold.address]} scaledUi={row.swap.scaledUi} />
            <AmountCell side={row.swap.bought} symbol={symbols[row.swap.bought.address]} scaledUi={row.swap.scaledUi} />
            {row.status === "priced" || row.status === "unreliable_market_price" ? (
              <PricedCells row={row} symbols={symbols} />
            ) : (
              <UnpricedCell row={row} />
            )}
          </tr>
          {row.status === "unreliable_market_price" && (
            <tr>
              <UnreliableReasons row={row} />
            </tr>
          )}
          {showExpected && (
            <ExpectedRealizedRow
              signature={row.swap.txSignature}
              sold={row.swap.sold}
              bought={row.swap.bought}
              feeLamports={Number(row.swap.networkFeeLamports ?? 0)}
            />
          )}
        </Fragment>
      ))}
    </DataTable>
  );
}
