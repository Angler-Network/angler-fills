import { formatUsd } from "@/lib/money";
import type { LatencyTotals } from "@/lib/report/ingest/latency-schema";
import { USD_PLACES } from "@/lib/report/view/display";
import { formatDelay } from "@/lib/report/view/latency-view";
import { costTextClass } from "./cost-tone";
import { StatTile } from "./stat-tile";

type LatencySummaryProps = {
  totals: LatencyTotals;
};

export function LatencySummary({ totals }: LatencySummaryProps) {
  return (
    <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
      <StatTile
        label="Swaps with news"
        value={`${totals.swapsWithNews} of ${totals.swaps}`}
        hint="A recent matching article was ingested before the swap"
      />
      <StatTile
        label="Median delay"
        value={totals.medianDelaySeconds === null ? "None" : formatDelay(totals.medianDelaySeconds)}
        hint="From the ingest of the newest article to the swap, over the swaps with news"
      />
      <StatTile
        label="Delay cost"
        value={formatUsd(totals.totalDelayCostUsd, USD_PLACES)}
        hint={`Sum over ${totals.swapsWithDelayCost} swaps; a gain counts against it`}
        valueClassName={costTextClass(totals.totalDelayCostUsd)}
      />
      <StatTile
        label="No news"
        value={String(totals.swapsWithoutNews)}
        hint={`Also listed: ${totals.swapsNewsNotCovered} not checked, ${totals.swapsWithoutRecentNews} too old, ${totals.swapsWithoutListedCoin} no listed coin, ${totals.swapsWithoutPublicationPrice} no usable candle at publication`}
      />
    </dl>
  );
}
