import { signedMoveOf, type Finding } from "@/lib/landing/figures";
import { formatRate, formatUsdSize } from "@/lib/format";
import { parseDecimal } from "@/lib/money";

type FindingMediansProps = {
  finding: Finding;
  /** Says what the medians mean for the rule, when no lead figure above already does. */
  showVerdict: boolean;
};

/** The median move after the rule's headlines and the median round trip, the two figures the backtest page leads with. */
export function FindingMedians({ finding, showVerdict }: FindingMediansProps) {
  const move = signedMoveOf(finding.medianMoveBps);
  const inside = parseDecimal(finding.medianMoveBps).abs().lte(parseDecimal(finding.medianCostBps));
  return (
    <div className="flex flex-col gap-1">
      <p className="text-control tabular-nums text-app-ink">
        Median move after a {finding.symbol} headline: {move.percent}{" "}
        <span className="text-app-muted">
          ({move.basis}) in {finding.holdingMinutes} min
        </span>
      </p>
      <p className="text-control tabular-nums text-app-ink">
        Median round trip at {formatUsdSize(finding.sizeUsd)}: {formatRate(finding.medianCostBps)}
      </p>
      {showVerdict && inside && (
        <p className="text-control text-app-muted">
          The median move is inside the cost: a trade this size loses on average.
        </p>
      )}
    </div>
  );
}
