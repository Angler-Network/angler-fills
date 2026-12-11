"use client";

import { useState } from "react";
import { SWAP_PAGE_SIZE } from "@/lib/report/view/paging";
import type { LatencyEntry } from "@/lib/report/ingest/latency-schema";
import { noRecentNewsText, OUTCOME_TEXT, PUBLICATION_TEXT, UNREAD_TEXT } from "@/lib/report/view/latency-view";
import { DelayCell, DelayCostCells } from "./latency-delay-cells";
import { LatencyNewsCell } from "./latency-news-cell";
import { LatencyTokenCell } from "./latency-token-cell";
import { TransactionCell } from "./transaction-cell";
import { DATA_ROW, DataTable } from "@/components/ui/data-table";

type LatencyTableProps = {
  /** Sorted by the caller. */
  entries: readonly LatencyEntry[];
  network: string;
  /** An article older than this at the swap is not counted. */
  maxNewsAgeMinutes: number;
};

const HEADINGS = [
  "Transaction (UTC)",
  "Token",
  "News before the swap (Angler ingest time, UTC)",
  "Delay (ingest to swap)",
  "Price at publication (USD)",
  "Fill price (USD)",
  "Delay cost (USD)",
];
const COLUMNS = HEADINGS.length;
const TRANSACTION_COLUMNS = 1;
const TOKEN_COLUMNS = 1;
/** Token, news and delay cells. */
const NEWS_COLUMNS = 3;

/** Fills the row to the last column: after the transaction cell, and after the token cell when the row has one. */
function Outcome({ text, detail, hasToken = true }: { text: string; detail?: string; hasToken?: boolean }) {
  const span = COLUMNS - TRANSACTION_COLUMNS - (hasToken ? TOKEN_COLUMNS : 0);
  return (
    <td colSpan={span} className="px-3 py-2 text-app-muted">
      {text}
      {detail !== undefined && <div className="text-caption text-app-faint tabular-nums">{detail}</div>}
    </td>
  );
}

function EntryCells({ entry, maxNewsAgeMinutes }: { entry: LatencyEntry; maxNewsAgeMinutes: number }) {
  switch (entry.status) {
    case "matched":
      return (
        <>
          <LatencyTokenCell token={entry.token} amount={entry.amount} />
          <LatencyNewsCell news={entry.news} />
          <DelayCell seconds={entry.delaySeconds} />
          <DelayCostCells entry={entry} />
        </>
      );
    case "no_publication_price":
    case "no_recent_news":
      return (
        <>
          <LatencyTokenCell token={entry.token} />
          <LatencyNewsCell news={entry.news} />
          <DelayCell
            seconds={entry.delaySeconds}
            label={entry.status === "no_recent_news" ? "Age of the article" : undefined}
          />
          <td colSpan={COLUMNS - TRANSACTION_COLUMNS - NEWS_COLUMNS} className="px-3 py-2 text-app-muted">
            {entry.status === "no_publication_price"
              ? PUBLICATION_TEXT[entry.reason]
              : noRecentNewsText(maxNewsAgeMinutes)}
          </td>
        </>
      );
    case "no_news":
    case "no_listed_coin":
      return (
        <>
          <LatencyTokenCell token={entry.token} />
          <Outcome text={OUTCOME_TEXT[entry.status]} />
        </>
      );
    case "news_not_covered":
      return (
        <>
          <LatencyTokenCell token={entry.token} />
          <Outcome text={OUTCOME_TEXT.news_not_covered} detail={`Read back to ${entry.coveredFrom}`} />
        </>
      );
    case "news_not_read":
      return (
        <>
          <LatencyTokenCell token={entry.token} />
          <Outcome text={OUTCOME_TEXT.news_not_read} detail={UNREAD_TEXT[entry.reason]} />
        </>
      );
    case "quote_swap":
    case "swap_not_priced":
      return <Outcome text={OUTCOME_TEXT[entry.status]} hasToken={false} />;
  }
}

/**
 * Every swap of the report, with the article and the candle its delay cost comes from. A swap with no news is listed
 * too, after the ones with a cost: the table shows the first page and a button opens the rest, as the cost table does.
 */
export function LatencyTable({ entries, network, maxNewsAgeMinutes }: LatencyTableProps) {
  const [shown, setShown] = useState(SWAP_PAGE_SIZE);
  const hidden = Math.max(0, entries.length - shown);
  return (
    <>
      <DataTable scrollLabel="Latency table, scrolls sideways" label="Latency tax by swap" headings={HEADINGS}>
        {entries.slice(0, shown).map((entry, index) => (
          <tr key={`${entry.swap.txSignature}-${index}`} className={DATA_ROW}>
            <TransactionCell swap={entry.swap} network={network} />
            <EntryCells entry={entry} maxNewsAgeMinutes={maxNewsAgeMinutes} />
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
