"use client";

import { useState } from "react";
import { SWAP_PAGE_SIZE } from "@/lib/report/view/paging";
import { type NewsMatch, PUBLICATION_TEXT } from "@/lib/report/view/latency/latency-view";
import { DelayCell, DelayCostCells } from "./latency-delay-cells";
import { LatencyNewsCell } from "./latency-news-cell";
import { LatencyTokenCell } from "./latency-token-cell";
import { TransactionCell } from "../swaps/transaction-cell";
import { DATA_ROW, DataTable } from "@/components/ui/data-table";

type LatencyTableProps = {
  /** Sorted by the caller. */
  entries: readonly NewsMatch[];
  network: string;
};

const HEADINGS = [
  "Transaction (UTC)",
  "Token",
  "News before the swap (time Angler read it, UTC)",
  "Delay (read to swap)",
  "Price at publication (USD)",
  "Fill price (USD)",
  "Delay cost (USD)",
];
const NUMERIC = new Set<string>([
  "Delay (read to swap)",
  "Price at publication (USD)",
  "Fill price (USD)",
  "Delay cost (USD)",
]);
const COLUMNS = HEADINGS.length;
const TRANSACTION_COLUMNS = 1;
/** Token, news and delay cells. */
const NEWS_COLUMNS = 3;

function EntryCells({ entry }: { entry: NewsMatch }) {
  return (
    <>
      <LatencyTokenCell token={entry.token} amount={entry.status === "matched" ? entry.amount : undefined} />
      <LatencyNewsCell news={entry.news} />
      <DelayCell seconds={entry.delaySeconds} />
      {entry.status === "matched" ? (
        <DelayCostCells entry={entry} />
      ) : (
        <td colSpan={COLUMNS - TRANSACTION_COLUMNS - NEWS_COLUMNS} className="px-3 py-2 text-app-muted">
          {PUBLICATION_TEXT[entry.reason]}
        </td>
      )}
    </>
  );
}

/**
 * The swaps that came within the news window of a headline, with the article and the candle their delay cost comes
 * from: the table shows the first page and a button opens the rest, as the cost table does.
 */
export function LatencyTable({ entries, network }: LatencyTableProps) {
  const [shown, setShown] = useState(SWAP_PAGE_SIZE);
  const hidden = Math.max(0, entries.length - shown);
  return (
    <>
      <DataTable
        scrollLabel="Latency table, scrolls sideways"
        label="Latency tax by swap"
        headings={HEADINGS}
        numeric={NUMERIC}
      >
        {entries.slice(0, shown).map((entry, index) => (
          <tr key={`${entry.swap.txSignature}-${index}`} className={DATA_ROW}>
            <TransactionCell swap={entry.swap} network={network} />
            <EntryCells entry={entry} />
          </tr>
        ))}
      </DataTable>
      {hidden > 0 && (
        <div className="flex flex-wrap items-center gap-3 text-caption text-app-muted">
          <span>
            Showing {shown} of {entries.length} swaps
          </span>
          <button
            type="button"
            className="underline underline-offset-2"
            onClick={() => setShown(shown + SWAP_PAGE_SIZE)}
          >
            Show {Math.min(SWAP_PAGE_SIZE, hidden)} more
          </button>
          <button type="button" className="underline underline-offset-2" onClick={() => setShown(entries.length)}>
            Show all
          </button>
        </div>
      )}
    </>
  );
}
