import { StatTile } from "@/components/report/stat-tile";
import { formatPercent, formatUsd, USD_PLACES } from "@/lib/money";
import type { BacktestResponse } from "@/lib/headline/api";
import { newsCounts } from "@/lib/headline/view/news-counts";
import { toneOf } from "@/lib/headline/view/trade-row";
import { toneClass } from "./tone";

type BacktestTotalsProps = {
  response: Pick<BacktestResponse, "news" | "result">;
};

/** The totals count taken trades only: a blocked trade is listed in the table and is in none of them. */
export function BacktestTotals({ response }: BacktestTotalsProps) {
  const { totals } = response.result;
  return (
    <section aria-labelledby="totals-title" className="rounded-card bg-app-card p-4">
      <h2 id="totals-title" className="mb-3 text-title">
        Totals
      </h2>
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile
          label="Net PnL"
          value={formatUsd(totals.netPnlUsd, USD_PLACES)}
          hint="Gross minus the estimated cost (entry at the rule size, exit at the exit size), taken trades only"
          valueClassName={toneClass(toneOf(totals.netPnlUsd))}
        />
        <StatTile label="Gross PnL" value={formatUsd(totals.grossPnlUsd, USD_PLACES)} hint="Before any cost" />
        <StatTile
          label="Cost"
          value={formatUsd(totals.costUsd, USD_PLACES)}
          hint="Estimated price impact and network fee of both swaps: entry at the rule size, exit at the exit size"
        />
        <StatTile
          label="Hit rate"
          value={totals.hitRate === null ? "none" : formatPercent(totals.hitRate)}
          hint="Taken trades with a net gain, over taken trades"
        />
        <StatTile label="Taken" value={String(totals.taken)} hint="In the figures above" />
        <StatTile
          label="Blocked by cost"
          value={String(totals.blockedByCost)}
          hint="Estimated above the limit: not in the totals"
        />
        <StatTile label="No price" value={String(totals.noPrice)} hint="No candle near the entry or the exit" />
        <StatTile
          label="Skipped, late"
          value={String(totals.skippedLate)}
          hint="Read by Angler long after publication"
        />
        <StatTile
          label="Skipped, trade open"
          value={String(totals.skippedOverlap)}
          hint="Ingested while a trade was open"
        />
        {newsCounts(response).map((count) => (
          <StatTile key={count.label} label={count.label} value={String(count.value)} hint={count.hint} />
        ))}
      </dl>
    </section>
  );
}
