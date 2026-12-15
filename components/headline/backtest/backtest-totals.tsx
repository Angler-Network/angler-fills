import { formatHitRate, formatRate, formatUsd } from "@/lib/shared/format";
import { StatTile } from "@/components/ui/stat-tile";
import type { BacktestResponse } from "@/lib/headline/schema/api";
import type { RulePatch } from "@/lib/headline/types";
import { highestBlockedCostBps } from "@/lib/headline/view/backtest/blocked-cost";
import { newsCounts, tradeCounts } from "@/lib/headline/view/backtest/news/news-counts";
import { averageRoundTripBps } from "@/lib/headline/view/backtest/tiles";
import { toneOf } from "@/lib/headline/view/trades/trade-row";
import { toneClass } from "../trades/tone";
import { Card } from "@/components/ui/card";
import { EdgeVerdict } from "./edge-verdict";
import { CountList } from "./count-list";
import { QuoteCheckLine } from "./quote-check-line";
import { TooFewTrades } from "./too-few-trades";

type BacktestTotalsProps = {
  response: Pick<
    BacktestResponse,
    "news" | "newsProvenance" | "result" | "minTrades" | "quoteCheck" | "token" | "costPool"
  >;
  onChangeRule: (patch: RulePatch) => void;
};

/** The totals count taken trades only: a blocked trade is listed in the table and is in none of them. Every figure names its n. */
export function BacktestTotals({ response, onChangeRule }: BacktestTotalsProps) {
  const { totals, rule } = response.result;
  const n = `n = ${totals.taken}`;
  const roundTrip = averageRoundTripBps(response.result.trades);
  return (
    <Card gap="none" titleId="totals-title" title="Totals">
      <EdgeVerdict edge={response.result.edge} trades={response.result.trades} />
      {totals.blockedNoEdge > 0 ? null : totals.taken < response.minTrades ? (
        <TooFewTrades
          totals={totals}
          minTrades={response.minTrades}
          rule={rule}
          lowestMinImportance={response.newsProvenance.mode === "demo" ? response.news.askedMinImportance : 0}
          costToClear={highestBlockedCostBps(response.result.trades)}
          onChange={onChangeRule}
        />
      ) : (
        <dl className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <StatTile
            label={`Net PnL (${n})`}
            value={formatUsd(totals.netPnlUsd)}
            hint="Gross minus the estimated cost, taken trades only"
            valueClassName={toneClass(toneOf(totals.netPnlUsd))}
          />
          <StatTile
            label={`Hit rate (${n})`}
            value={formatHitRate(totals.winners, totals.taken)}
            hint="Taken trades with a net gain, over taken trades"
          />
          <StatTile
            label={`Average round trip (${n})`}
            value={roundTrip === null ? "none" : formatRate(roundTrip)}
            hint="Estimated price impact and network fee of both swaps, in bps of the size"
          />
        </dl>
      )}
      <QuoteCheckLine check={response.quoteCheck} costPool={response.costPool} symbol={response.token.symbol} />
      <details className="mt-4">
        <summary className="cursor-pointer text-caption text-app-muted">
          Details: gross, cost and where the news went
        </summary>
        <dl className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
          <StatTile label={`Gross PnL (${n})`} value={formatUsd(totals.grossPnlUsd)} hint="Before any cost" />
          <StatTile
            label={`Cost (${n})`}
            value={formatUsd(totals.costUsd)}
            hint="Estimated price impact and network fee of both swaps: entry at the rule size, exit at the exit size"
          />
        </dl>
        <CountList title="Where the news went" counts={[...newsCounts(response), ...tradeCounts(totals)]} />
      </details>
    </Card>
  );
}
