"use client";

import { Fragment, useState } from "react";
import { SourceChip } from "@/components/ui/source-chip";
import { PROVIDERS } from "@/lib/links";
import type { ReportRow, WalletReport } from "@/lib/report/ingest/report-schema";
import { rpcLimitedText } from "@/lib/report/view/source-notes";
import { pageSwapRows, SWAP_PAGE_SIZE } from "@/lib/report/view/paging";
import { AmountCell } from "./amount-cell";
import { PricedCells } from "./priced-cells";
import { TransactionCell } from "./transaction-cell";
import { UnpricedCell } from "./unpriced-cell";
import { UnreliableReasons } from "./unreliable-reasons";
import { Card } from "@/components/ui/card";
import { DATA_ROW, DataTable } from "@/components/ui/data-table";

type SwapTableProps = {
  /** Sorted by the caller. */
  rows: readonly ReportRow[];
  mostExpensive: ReportRow | null;
  provenance: WalletReport["provenance"];
  network: string;
  /** The symbol of each token mint that Coingecko names. */
  symbols: WalletReport["tokenSymbols"];
  /** Transactions whose fee the RPC did not serve: the fee line says so. */
  transactionsRpcLimited: number;
};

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

/** Every swap with the inputs of its cost, so a reader can redo the figure from the row. */
export function SwapTable({
  rows,
  mostExpensive,
  provenance,
  network,
  symbols,
  transactionsRpcLimited,
}: SwapTableProps) {
  const [shown, setShown] = useState(SWAP_PAGE_SIZE);
  const [shownUnpriced, setShownUnpriced] = useState(SWAP_PAGE_SIZE);
  const page = pageSwapRows(rows, shown, shownUnpriced);
  return (
    <Card gap="none" titleId="swaps-title" title="Swaps, most expensive first">
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        <SourceChip
          subject="Fill, market price and pool liquidity"
          provider={PROVIDERS.coingecko}
          provenance={provenance.coingecko}
        />
        <SourceChip
          subject="Network fee"
          provider={{ name: "Solana" }}
          provenance={provenance.solana}
          detail={rpcLimitedText(transactionsRpcLimited)}
        />
      </div>
      <DataTable scrollLabel="Swap table, scrolls sideways" labelledBy="swaps-title" headings={HEADINGS}>
        {page.visible.map((row, index) => (
          <Fragment key={`${row.swap.txSignature}-${index}`}>
            {index === page.unpricedFrom && page.unpricedCount > 0 && (
              <tr>
                <th
                  colSpan={HEADINGS.length}
                  scope="rowgroup"
                  className="px-3 pb-1 pt-4 text-left text-caption font-normal text-app-muted"
                >
                  {page.unpricedCount} {page.unpricedCount === 1 ? "swap" : "swaps"} without a priced cost, not in the
                  totals
                </th>
              </tr>
            )}
            <tr className={`${DATA_ROW} ${row === mostExpensive ? "bg-app-selected" : ""}`}>
              <TransactionCell swap={row.swap} network={network} mostExpensive={row === mostExpensive} />
              <AmountCell side={row.swap.sold} symbol={symbols[row.swap.sold.address]} scaledUi={row.swap.scaledUi} />
              <AmountCell
                side={row.swap.bought}
                symbol={symbols[row.swap.bought.address]}
                scaledUi={row.swap.scaledUi}
              />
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
          </Fragment>
        ))}
      </DataTable>
      {page.hidden > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-3 text-caption text-app-muted">
          <span>
            Showing {shown} of {page.pricedCount} priced swaps
          </span>
          <button
            type="button"
            className="underline underline-offset-2"
            onClick={() => setShown(shown + SWAP_PAGE_SIZE)}
          >
            Show {Math.min(SWAP_PAGE_SIZE, page.hidden)} more
          </button>
          <button type="button" className="underline underline-offset-2" onClick={() => setShown(page.pricedCount)}>
            Show all
          </button>
        </div>
      )}
      {page.hiddenUnpriced > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-3 text-caption text-app-muted">
          <span>
            Showing {shownUnpriced} of {page.unpricedCount} swaps without a priced cost
          </span>
          <button
            type="button"
            className="underline underline-offset-2"
            onClick={() => setShownUnpriced(shownUnpriced + SWAP_PAGE_SIZE)}
          >
            Show {Math.min(SWAP_PAGE_SIZE, page.hiddenUnpriced)} more
          </button>
          <button
            type="button"
            className="underline underline-offset-2"
            onClick={() => setShownUnpriced(page.unpricedCount)}
          >
            Show all
          </button>
        </div>
      )}
    </Card>
  );
}
