import type { TimelineSummary } from "@/lib/headline/timeline/schema";
import { summaryText } from "@/lib/headline/view/trades/timeline-view";
import { Card } from "@/components/ui/card";

type TimelineSummaryLineProps = {
  summary: TimelineSummary;
};

/** How fast the rule's trades came after the headline, and how much of the move the price held by then. */
export function TimelineSummaryLine({ summary }: TimelineSummaryLineProps) {
  const text = summaryText(summary);
  if (text === null) return null;
  return (
    <Card titleId="speed-title" title="From the headline to the entry">
      <p className="text-control text-app-ink">{text}</p>
      <p className="text-caption text-app-muted">
        Open a trade below for its own timeline: each moment, its seconds and the price then.
      </p>
    </Card>
  );
}
