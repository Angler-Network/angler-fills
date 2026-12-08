import type { TradeRowView } from "@/lib/headline/view/trade-row";
import { COST_NAME } from "@/lib/headline/view/trade-row";
import { TradeRow } from "./trade-row";

type TradeTableProps = {
  rows: readonly TradeRowView[];
};

const HEADINGS = [
  "Status",
  "News",
  "Entry candle (open, USD)",
  "Exit candle (open, USD)",
  "Gross (USD, % of size)",
  "Estimated cost, the gate (bps)",
  `${COST_NAME} (USD, bps)`,
  "Net (USD)",
] as const;

/** Every news item that matched the rule, by ingest time, with the reason when it was not traded. */
export function TradeTable({ rows }: TradeTableProps) {
  return (
    <section aria-labelledby="trades-title" className="rounded-card bg-app-card p-4">
      <h2 id="trades-title" className="mb-3 text-title">
        Trades, by ingest time
      </h2>
      {rows.length === 0 ? (
        <p className="text-body text-app-muted">No news item matched the rule.</p>
      ) : (
        <>
          <p className="mb-3 text-label text-app-muted">
            Entry candle (open): the series has a candle only for a minute with a trade, so in a quiet pool the first
            candle that opens after the ingest can be minutes later. Coingecko opens a candle at the close of the
            previous candle, so the open is the close of the last minute with a trade before the entry candle, which can
            be before or after the news. Each row shows the wait: the entry price can be older than the news.
          </p>
          <div className="overflow-x-auto">
            <table aria-labelledby="trades-title" className="w-full min-w-[64rem] text-left text-body">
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
                {rows.map((row) => (
                  <TradeRow key={row.newsId} row={row} />
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
