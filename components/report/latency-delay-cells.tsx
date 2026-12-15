import { formatPercent, formatTokenPrice, formatUsd } from "@/lib/shared/format";
import { formatUtcMinute } from "@/lib/shared/format-time";
import { formatDelay } from "@/lib/report/view/latency-view";
import { useCostTone } from "./cost-levels";
import type { LatencyEntry } from "@/lib/report/ingest/latency-schema";

type Matched = Extract<LatencyEntry, { status: "matched" }>;

export function DelayCell({ seconds, label }: { seconds: string; label?: string }) {
  return (
    <td
      className="px-3 py-2 text-right tabular-nums"
      title={`${seconds} seconds from the time Angler read it to the swap`}
    >
      {formatDelay(seconds)}
      {label !== undefined && <div className="text-caption text-app-faint">{label}</div>}
    </td>
  );
}

/** The three figures of a delay cost, each next to the input it comes from. */
export function DelayCostCells({ entry }: { entry: Matched }) {
  const tone = useCostTone().share(entry.delayCostShare);
  return (
    <>
      <td className="px-3 py-2 text-right">
        <div className="tabular-nums" title={entry.publication.price}>
          {formatTokenPrice(entry.publication.price)}
        </div>
        <div className="text-caption text-app-muted tabular-nums">
          Candle opens {formatUtcMinute(entry.publication.candleTimestamp)}
        </div>
      </td>
      <td className="px-3 py-2 text-right">
        <div className="tabular-nums" title={entry.fillPriceUsd}>
          {formatTokenPrice(entry.fillPriceUsd)}
        </div>
        <div className="text-caption text-app-faint">USD per token, from the swap&apos;s amounts</div>
      </td>
      <td className="px-3 py-2 text-right">
        <div className={`tabular-nums ${tone}`} title={entry.delayCostUsd}>
          {formatUsd(entry.delayCostUsd)}
        </div>
        <div className={`text-caption tabular-nums ${tone}`} title={entry.delayCostShare}>
          {formatPercent(entry.delayCostShare)}
        </div>
      </td>
    </>
  );
}
