import { ScrollTable } from "@/components/ui/scroll-table";
import type { TradeRowView } from "@/lib/headline/view/trade-row";
import type { RowReplay } from "./row-replay";
import { TradeRow } from "./trade-row";
import { TRADE_COLUMNS } from "./trade-columns";
import { Card } from "@/components/ui/card";
import type { ReactNode } from "react";

type TradeTableProps = {
  rows: readonly TradeRowView[];
  /** The chart of a row, by news id, for the rows that have one. */
  charts: Readonly<Record<string, ReactNode>>;
  replay: RowReplay | null;
};

/** Every news item that matched the rule, by ingest time, with the reason when it was not traded. Not drawn for no item. */
export function TradeTable({ rows, charts, replay }: TradeTableProps) {
  return (
    <Card gap="none" titleId="trades-title" title="Trades, by the time Angler read the news">
      <>
        <p className="mb-3 text-caption text-app-muted">
          Entry: the close of the first minute candle that opens at or after the time Angler read the news. Exit: the
          close of the first candle at or after the entry candle plus the holding time. Both prices traded after the
          news. Each row shows the wait.
        </p>
        <ScrollTable label="Trade table, scrolls sideways">
          <table
            aria-labelledby="trades-title"
            role="table"
            className="w-full text-left text-body max-md:block md:min-w-[64rem]"
          >
            <thead role="rowgroup" className="max-md:hidden">
              <tr className="text-caption text-app-muted">
                {Object.values(TRADE_COLUMNS).map((heading) => (
                  <th key={heading} scope="col" className="px-3 py-2 font-normal">
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody role="rowgroup" className="max-md:block">
              {rows.map((row) => (
                <TradeRow key={row.newsId} row={row} chart={charts[row.newsId]} replay={replay} />
              ))}
            </tbody>
          </table>
        </ScrollTable>
      </>
    </Card>
  );
}
