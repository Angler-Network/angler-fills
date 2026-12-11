import { formatPercent, formatUsd } from "@/lib/format";
import { StatTile } from "@/components/report/stat-tile";
import type { BacktestResponse } from "@/lib/headline/api";
import { newsCounts, tradeCounts } from "@/lib/headline/view/news-counts";
import { toneOf } from "@/lib/headline/view/trade-row";
import { toneClass } from "./tone";
import { Card } from "@/components/ui/card";
import { CountList } from "./count-list";

type BacktestTotalsProps = {
  response: Pick<BacktestResponse, "news" | "result">;
};

/** The totals count taken trades only: a blocked trade is listed in the table and is in none of them. */
export function BacktestTotals({ response }: BacktestTotalsProps) {
  const { totals } = response.result;
  return (
    <Card gap="none" titleId="totals-title" title="Totals">
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile
          label="Net PnL"
          value={formatUsd(totals.netPnlUsd)}
          hint="Gross minus the estimated cost (entry at the rule size, exit at the exit size), taken trades only"
          valueClassName={toneClass(toneOf(totals.netPnlUsd))}
        />
        <StatTile label="Gross PnL" value={formatUsd(totals.grossPnlUsd)} hint="Before any cost" />
        <StatTile
          label="Cost"
          value={formatUsd(totals.costUsd)}
          hint="Estimated price impact and network fee of both swaps: entry at the rule size, exit at the exit size"
        />
        <StatTile
          label="Hit rate"
          value={totals.hitRate === null ? "none" : formatPercent(totals.hitRate)}
          hint="Taken trades with a net gain, over taken trades"
        />
      </dl>
      <CountList title="Where the news went" counts={[...newsCounts(response), ...tradeCounts(totals)]} />
    </Card>
  );
}
