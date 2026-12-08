import { formatPercent, formatUsd, formatUsdPrice } from "@/lib/money";
import { USD_PLACES } from "@/lib/report/view/display";
import { formatUtcMinute } from "@/lib/report/view/format-time";
import { formatDelay } from "@/lib/report/view/latency-view";
import { costTextClass } from "./cost-tone";
import type { LatencyEntry } from "@/lib/report/ingest/latency-schema";

type Matched = Extract<LatencyEntry, { status: "matched" }>;

export function DelayCell({ seconds, label }: { seconds: string; label?: string }) {
  return (
    <td className="px-3 py-2 tabular-nums" title={`${seconds} seconds from ingest to swap`}>
      {formatDelay(seconds)}
      {label !== undefined && <div className="text-label text-app-faint">{label}</div>}
    </td>
  );
}

/** The three figures of a delay cost, each next to the input it comes from. */
export function DelayCostCells({ entry }: { entry: Matched }) {
  const tone = costTextClass(entry.delayCostUsd);
  return (
    <>
      <td className="px-3 py-2">
        <div className="tabular-nums" title={entry.publication.price}>
          {formatUsdPrice(entry.publication.price)}
        </div>
        <div className="text-label text-app-muted tabular-nums">
          Candle opens {formatUtcMinute(entry.publication.candleTimestamp)}
        </div>
      </td>
      <td className="px-3 py-2">
        <div className="tabular-nums" title={entry.fillPriceUsd}>
          {formatUsdPrice(entry.fillPriceUsd)}
        </div>
        <div className="text-label text-app-faint">USD per token, from the swap&apos;s amounts</div>
      </td>
      <td className="px-3 py-2">
        <div className={`tabular-nums ${tone}`} title={entry.delayCostUsd}>
          {formatUsd(entry.delayCostUsd, USD_PLACES)}
        </div>
        <div className={`text-label tabular-nums ${tone}`} title={entry.delayCostShare}>
          {formatPercent(entry.delayCostShare)}
        </div>
      </td>
    </>
  );
}
