import type { LatencyEntry } from "@/lib/report/ingest/latency-schema";
import { OUTCOME_TEXT } from "@/lib/report/view/latency-view";
import { DelayCell, DelayCostCells } from "./latency-delay-cells";
import { LatencyNewsCell } from "./latency-news-cell";
import { LatencyTokenCell } from "./latency-token-cell";
import { TransactionCell } from "./transaction-cell";

type LatencyTableProps = {
  /** Sorted by the caller. */
  entries: readonly LatencyEntry[];
};

const HEADINGS = [
  "Transaction",
  "Token",
  "News before the swap",
  "Delay",
  "Price at publication",
  "Fill price",
  "Delay cost",
];
const OUTCOME_COLUMNS = 4;

function Outcome({ text, detail }: { text: string; detail?: string }) {
  return (
    <td colSpan={OUTCOME_COLUMNS} className="px-3 py-2 text-app-muted">
      {text}
      {detail !== undefined && <div className="text-label text-app-faint tabular-nums">{detail}</div>}
    </td>
  );
}

function EntryCells({ entry }: { entry: LatencyEntry }) {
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
      return (
        <>
          <LatencyTokenCell token={entry.token} />
          <LatencyNewsCell news={entry.news} />
          <DelayCell seconds={entry.delaySeconds} />
          <td colSpan={3} className="px-3 py-2 text-app-muted">
            {OUTCOME_TEXT.no_publication_price}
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
    case "quote_swap":
    case "swap_not_priced":
      return <Outcome text={OUTCOME_TEXT[entry.status]} />;
  }
}

/** Every swap of the report, with the article and the candle its delay cost comes from. A swap with no news is listed, not dropped. */
export function LatencyTable({ entries }: LatencyTableProps) {
  return (
    <div className="overflow-x-auto">
      <table aria-label="Latency tax by swap" className="w-full min-w-[72rem] text-left text-body">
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
          {entries.map((entry, index) => (
            <tr key={`${entry.swap.txSignature}-${index}`} className="border-t border-app-hairline align-top">
              <TransactionCell swap={entry.swap} />
              <EntryCells entry={entry} />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
