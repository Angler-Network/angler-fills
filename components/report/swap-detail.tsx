import { Fragment } from "react";
import { DataTable, DATA_ROW } from "@/components/ui/data-table";
import type { ReportRow, WalletReport } from "@/lib/report/ingest/report-schema";
import { AmountCell } from "./amount-cell";
import { ExpectedRealizedRow } from "./expected-realized-row";
import { PricedCells } from "./priced-cells";
import { TransactionCell } from "./transaction-cell";
import { UnpricedCell } from "./unpriced-cell";
import { UnreliableReasons } from "./unreliable-reasons";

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

type SwapDetailProps = {
  legs: readonly ReportRow[];
  /** The leg to label as the most expensive swap of the wallet, if it is among these. */
  mostExpensive: ReportRow | null;
  network: string;
  symbols: WalletReport["tokenSymbols"];
  label: string;
};

/** Every input of the cost of one swap, or of each leg of a transaction, so a reader can redo the figure from the row. */
export function SwapDetail({ legs, mostExpensive, network, symbols, label }: SwapDetailProps) {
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
          <ExpectedRealizedRow row={row} />
        </Fragment>
      ))}
    </DataTable>
  );
}
