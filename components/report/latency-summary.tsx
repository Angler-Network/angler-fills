import { formatUsd, USD_PLACES } from "@/lib/money";
import type { LatencyTotals } from "@/lib/report/ingest/latency-schema";
import { formatDelay } from "@/lib/report/view/latency-view";
import { costTextClass } from "./cost-tone";
import { StatTile } from "./stat-tile";

type LatencySummaryProps = {
  totals: LatencyTotals;
  maxNewsAgeMinutes: number;
};

export function LatencySummary({ totals, maxNewsAgeMinutes }: LatencySummaryProps) {
  return (
    <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
      <StatTile
        label="Swaps with news"
        value={`${totals.swapsWithNews} of ${totals.swaps}`}
        hint={`An article was ingested less than ${maxNewsAgeMinutes} min before the swap`}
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
        hint={`Also listed: ${totals.swapsNewsNotCovered} not checked, ${totals.swapsNewsNotRead} news not read, ${totals.swapsWithoutRecentNews} no news within ${maxNewsAgeMinutes} min, ${totals.swapsWithoutListedCoin} no listed coin, ${totals.swapsWithoutPublicationPrice} no usable candle at publication`}
      />
    </dl>
  );
}
