import { formatPercent, formatUsd } from "@/lib/format";
import { StatTile } from "@/components/report/stat-tile";
import type { BacktestResponse } from "@/lib/headline/api";
import type { RulePatch } from "@/lib/headline/types";
import { highestBlockedCostBps } from "@/lib/headline/view/blocked-cost";
import { newsCounts, tradeCounts } from "@/lib/headline/view/news-counts";
import { toneOf } from "@/lib/headline/view/trade-row";
import { toneClass } from "./tone";
import { Card } from "@/components/ui/card";
import { CountList } from "./count-list";
import { TooFewTrades } from "./too-few-trades";

type BacktestTotalsProps = {
  response: Pick<BacktestResponse, "news" | "newsProvenance" | "result" | "minTrades">;
  onChangeRule: (patch: RulePatch) => void;
};

/** The totals count taken trades only: a blocked trade is listed in the table and is in none of them. Every figure names its n. */
export function BacktestTotals({ response, onChangeRule }: BacktestTotalsProps) {
  const { totals, rule } = response.result;
  const n = `n = ${totals.taken}`;
  return (
    <Card gap="none" titleId="totals-title" title="Totals">
      {totals.taken < response.minTrades ? (
        <TooFewTrades
          totals={totals}
          minTrades={response.minTrades}
          rule={rule}
          lowestMinImportance={response.newsProvenance.mode === "demo" ? response.news.askedMinImportance : 0}
          costToClear={highestBlockedCostBps(response.result.trades)}
          onChange={onChangeRule}
        />
      ) : (
        <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatTile
            label={`Net PnL (${n})`}
            value={formatUsd(totals.netPnlUsd)}
            hint="Gross minus the estimated cost (entry at the rule size, exit at the exit size), taken trades only"
            valueClassName={toneClass(toneOf(totals.netPnlUsd))}
          />
          <StatTile label={`Gross PnL (${n})`} value={formatUsd(totals.grossPnlUsd)} hint="Before any cost" />
          <StatTile
            label={`Cost (${n})`}
            value={formatUsd(totals.costUsd)}
            hint="Estimated price impact and network fee of both swaps: entry at the rule size, exit at the exit size"
          />
          <StatTile
            label={`Hit rate (${n})`}
            value={totals.hitRate === null ? "none" : formatPercent(totals.hitRate)}
            hint="Taken trades with a net gain, over taken trades"
          />
        </dl>
      )}
      <CountList title="Where the news went" counts={[...newsCounts(response), ...tradeCounts(totals)]} />
    </Card>
  );
}
