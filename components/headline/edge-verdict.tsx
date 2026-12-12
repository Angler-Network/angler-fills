import type { EdgeCheck } from "@/lib/headline/edge";
import { edgeBlockedSummary } from "@/lib/headline/view/edge-blocked";
import { edgeSentence } from "@/lib/headline/view/edge-text";
import type { TradeResult } from "@/lib/headline/types";

type EdgeVerdictProps = {
  edge: EdgeCheck;
  trades: readonly TradeResult[];
};

const TONES = { no_edge: "text-app-warn", edge: "text-app-up", not_checked: "text-app-muted" } as const;

/** The edge check of the run in one line: the median move of the rule's headlines against its cost, and what the blocked trades would have made. */
export function EdgeVerdict({ edge, trades }: EdgeVerdictProps) {
  const blocked = edgeBlockedSummary(trades);
  return (
    <div role="status" className="flex flex-col gap-1">
      <p className={`text-body ${TONES[edge.verdict]}`}>
        {edge.verdict === "no_edge" && (
          <strong className="text-title">The guard blocks every trade of this rule. </strong>
        )}
        {edgeSentence(edge)}
      </p>
      {blocked !== null && (
        <p className="text-body tabular-nums text-app-ink">
          Without the check, the {blocked.count} blocked trades would have netted {blocked.netText} ({blocked.winners}{" "}
          of {blocked.count} gained). They are in no total.
        </p>
      )}
      {edge.verdict === "no_edge" && (
        <p className="text-caption text-app-muted">
          The median is over every headline of the run, so this is the verdict on the rule, not a figure known at the
          time of one headline.
        </p>
      )}
    </div>
  );
}
