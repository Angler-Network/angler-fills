"use client";

import { chipClass } from "@/components/ui/segmented";
import { type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { Article } from "@/lib/headline/api";
import type { TradeResult } from "@/lib/headline/types";
import { tableRows, type TradeOrder, tradeLineView } from "@/lib/headline/view/trades/trade-line";
import { type RowSources, tradeRowView } from "@/lib/headline/view/trades/trade-row";
import type { RowReplay } from "./row-replay";
import { TRADE_COLUMNS, WIDE } from "./trade-columns";
import { TradeRow } from "./trade-row";
import type { TimelineStep } from "@/lib/headline/timeline/timeline";

type TradeTableProps = {
  trades: readonly TradeResult[];
  articles: Readonly<Record<string, Article>>;
  sources: RowSources;
  /** The timeline of each priced trade, by news id, and what its prices are read from. */
  timelines: Readonly<Record<string, readonly TimelineStep[]>>;
  priceSource: string;
  /** The chart of a trade, by news id, for the trades that have one. */
  charts: Readonly<Record<string, ReactNode>>;
  replay: RowReplay | null;
  /** Rows rendered until the reader asks for all of them. */
  maxRows: number;
};

const ORDERS: readonly { order: TradeOrder; label: string }[] = [
  { order: "time", label: "Time" },
  { order: "net", label: "Net" },
];

/**
 * Every news item that matched the rule, one line each, by ingest time or by net. A line opens to the inputs of its
 * figures. The first `maxRows` lines render at once, the rest on request, so a stock with a thousand headlines stays light.
 */
export function TradeTable({
  trades,
  articles,
  sources,
  timelines,
  priceSource,
  charts,
  replay,
  maxRows,
}: TradeTableProps) {
  const [order, setOrder] = useState<TradeOrder>("time");
  const [showAll, setShowAll] = useState(false);
  const { rows, hidden } = tableRows(trades, order, maxRows, showAll);
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const toggle = (newsId: string) => {
    const next = new Set(open);
    if (!next.delete(newsId)) next.add(newsId);
    setOpen(next);
  };
  return (
    <Card gap="none" titleId="trades-title" title="Trades, by the time Angler read the news">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <p className="max-w-3xl text-caption text-app-muted">
          Entry: the close of the first minute candle that opens at or after the time Angler read the news. Exit: the
          close of the first candle at or after the entry candle plus the holding time. Both prices traded after the
          news. Cost: the round trip in bps of the size; the exit sells at the exit price, so a row&apos;s cost moves a
          little around the cost at the rule&apos;s size. Open a line for its article, its candles and the inputs of
          every figure.
        </p>
        <div className="flex items-center gap-1.5 text-caption text-app-muted">
          <span id="trade-order-label">Sort by</span>
          <div role="group" aria-labelledby="trade-order-label" className="flex gap-1">
            {ORDERS.map((item) => (
              <button
                key={item.order}
                type="button"
                aria-pressed={order === item.order}
                onClick={() => setOrder(item.order)}
                className={chipClass(order === item.order)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table aria-labelledby="trades-title" className="w-full text-left text-[12px] tabular-nums max-md:block">
          <thead className="max-md:hidden">
            <tr className="text-[11px] font-medium text-app-faint">
              {TRADE_COLUMNS.map((column) => (
                <th
                  key={column.title}
                  scope="col"
                  className={`px-3 py-2 font-normal whitespace-nowrap ${"numeric" in column ? "text-right" : ""} ${"wide" in column ? WIDE : ""}`}
                >
                  {column.title}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="max-md:block">
            {rows.map((trade) => (
              <TradeRow
                key={trade.newsId}
                row={tradeRowView(trade, articles[trade.newsId], sources)}
                line={tradeLineView(trade)}
                expanded={open.has(trade.newsId)}
                onToggle={() => toggle(trade.newsId)}
                timeline={
                  timelines[trade.newsId] === undefined ? null : { steps: timelines[trade.newsId] ?? [], priceSource }
                }
                chart={charts[trade.newsId]}
                replay={replay}
              />
            ))}
          </tbody>
        </table>
      </div>
      {hidden > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-3 text-caption text-app-muted">
          <span>
            Showing {rows.length} of {trades.length} trades.
          </span>
          <Button type="button" variant="secondary" onClick={() => setShowAll(true)}>
            Show all {trades.length} trades
          </Button>
        </div>
      )}
    </Card>
  );
}
