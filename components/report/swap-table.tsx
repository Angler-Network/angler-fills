"use client";

import { Fragment, useState } from "react";
import { SourceLine } from "@/components/ui/source-line";
import { PROVIDERS } from "@/lib/links";
import type { ReportRow, WalletReport } from "@/lib/report/ingest/report-schema";
import { ScrollTable } from "@/components/ui/scroll-table";
import { rpcLimitedText } from "@/lib/report/view/source-notes";
import { pageSwapRows, SWAP_PAGE_SIZE } from "@/lib/report/view/paging";
import { AmountCell } from "./amount-cell";
import { PricedCells } from "./priced-cells";
import { TransactionCell } from "./transaction-cell";
import { UnpricedCell } from "./unpriced-cell";
import { UnreliableReasons } from "./unreliable-reasons";

type SwapTableProps = {
  /** Sorted by the caller. */
  rows: readonly ReportRow[];
  mostExpensive: ReportRow | null;
  provenance: WalletReport["provenance"];
  network: string;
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
export function SwapTable({ rows, mostExpensive, provenance, network, transactionsRpcLimited }: SwapTableProps) {
  const [shown, setShown] = useState(SWAP_PAGE_SIZE);
  const page = pageSwapRows(rows, shown);
  return (
    <section aria-labelledby="swaps-title" className="rounded-card bg-app-card p-4">
      <h2 id="swaps-title" className="mb-3 text-title">
        Swaps, most expensive first
      </h2>
      <div className="mb-3 flex flex-col gap-0.5">
        <SourceLine
          subject="Fill, market price and pool liquidity"
          provider={PROVIDERS.coingecko}
          provenance={provenance.coingecko}
        />
        <SourceLine
          subject="Network fee"
          provider={{ name: "Solana" }}
          provenance={provenance.solana}
          detail={rpcLimitedText(transactionsRpcLimited)}
        />
      </div>
      <ScrollTable label="Swap table, scrolls sideways">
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
            {page.visible.map((row, index) => (
              <Fragment key={`${row.swap.txSignature}-${index}`}>
                {index === page.unpricedFrom && page.unpricedCount > 0 && (
                  <tr>
                    <th
                      colSpan={HEADINGS.length}
                      scope="rowgroup"
                      className="px-3 pb-1 pt-4 text-left text-label font-normal text-app-muted"
                    >
                      {page.unpricedCount} {page.unpricedCount === 1 ? "swap" : "swaps"} without a priced cost, always
                      listed
                    </th>
                  </tr>
                )}
                <tr
                  className={`border-t border-app-hairline align-top ${row === mostExpensive ? "bg-app-selected" : ""}`}
                >
                  <TransactionCell swap={row.swap} network={network} mostExpensive={row === mostExpensive} />
                  <AmountCell side={row.swap.sold} scaledUi={row.swap.scaledUi} />
                  <AmountCell side={row.swap.bought} scaledUi={row.swap.scaledUi} />
                  {row.status === "priced" || row.status === "unreliable_market_price" ? (
                    <PricedCells row={row} />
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
          </tbody>
        </table>
      </ScrollTable>
      {page.hidden > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-3 text-label text-app-muted">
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
    </section>
  );
}
