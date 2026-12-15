import { Badge } from "@/components/ui/badge";
import type { PartialSummary } from "@/lib/report/view/summary/partial";

type PartialChipProps = {
  summary: PartialSummary;
  /** The server is reading the missing fees: the total will change. */
  filling: boolean;
};

/** One amber chip for everything a report lacks, which opens to say what each part is. */
export function PartialChip({ summary, filling }: PartialChipProps) {
  return (
    <details>
      <summary className="inline-flex cursor-pointer list-none flex-wrap items-center gap-2">
        <Badge tone="warn" wrap>
          {summary.label}
        </Badge>
        {filling && <span className="text-caption text-app-muted">Reading the rest in the background</span>}
      </summary>
      <div className="mt-2 flex flex-col gap-2 rounded-inset bg-app-field p-3 text-caption text-app-muted">
        {summary.reasons.map((reason) => (
          <p key={reason}>{reason}</p>
        ))}
      </div>
    </details>
  );
}
