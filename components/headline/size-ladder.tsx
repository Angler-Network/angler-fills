"use client";

import { type LadderSwap, useSizeLadder } from "@/hooks/use-size-ladder";
import { Button } from "@/components/ui/button";
import { formatRate, formatUsdSize } from "@/lib/format";
import { formatUtcClock } from "@/lib/report/view/format-time";
import { MS_PER_SECOND } from "@/lib/time";

const HEAD = "px-3 py-2 text-[11px] font-normal text-app-muted";
const CELL = "px-3 py-2 text-right tabular-nums";

/** The rule's round trip at $100, $1,000 and $5,000 side by side, read from Jupiter when asked. */
export function SizeLadder({ swap }: { swap: LadderSwap }) {
  const { state, read } = useSizeLadder(swap);
  if (state.status === "idle" || state.status === "error") {
    return (
      <div className="flex flex-col items-start gap-2">
        <Button variant="secondary" type="button" onClick={read}>
          Price this rule at $100, $1,000 and $5,000
        </Button>
        {state.status === "error" && (
          <p role="alert" className="text-caption text-app-danger">
            {state.message}
          </p>
        )}
      </div>
    );
  }
  if (state.status === "loading") {
    return (
      <p role="status" className="text-caption text-app-muted">
        Reading 12 Jupiter quotes…
      </p>
    );
  }
  const clock = formatUtcClock(Math.floor(Date.parse(state.readAt) / MS_PER_SECOND)).slice(0, 5);
  return (
    <div className="flex flex-col gap-1">
      <table className="w-full text-control">
        <caption className="pb-1 text-left text-caption text-app-muted">
          The same rule at three sizes, quoted {clock} UTC: the round trip, network fees included, and its parts.
        </caption>
        <thead>
          <tr className="border-b border-app-hairline">
            <th className={`${HEAD} text-left`}>Size (USD)</th>
            <th className={`${HEAD} text-right`}>Round trip</th>
            <th className={`${HEAD} text-right`}>Impact in</th>
            <th className={`${HEAD} text-right`}>Impact out</th>
            <th className={`${HEAD} text-right`}>Pool fees and spread</th>
          </tr>
        </thead>
        <tbody>
          {state.rows.map((row) => (
            <tr key={row.sizeUsd} className="border-b border-app-hairline last:border-b-0">
              <td className="px-3 py-2 tabular-nums">{formatUsdSize(row.sizeUsd)}</td>
              <td className={`${CELL} text-app-ink`}>{formatRate(row.roundTripBps)}</td>
              <td className={CELL}>{formatRate(row.entryImpactBps)}</td>
              <td className={CELL}>{formatRate(row.exitImpactBps)}</td>
              <td className={CELL}>{formatRate(row.routeBps)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
