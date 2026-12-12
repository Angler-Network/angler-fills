import { type Funnel, type FunnelSegment } from "@/lib/headline/view/funnel";

type FunnelBarProps = {
  funnel: Funnel;
  /** The segment whose rows the table shows. Null: every row. */
  selected: FunnelSegment["key"] | null;
  onSelect: (key: FunnelSegment["key"] | null) => void;
};

const BAR_TONES: Record<FunnelSegment["key"], string> = {
  taken: "bg-app-brand",
  blocked: "bg-app-down",
  no_edge: "bg-app-warn",
  no_price: "bg-app-muted",
  skipped: "bg-app-hairline-strong",
  not_run: "bg-app-chip",
};

/** What became of the headlines linked to the coin: one bar split by outcome, each part a button that filters the trades. */
export function FunnelBar({ funnel, selected, onSelect }: FunnelBarProps) {
  const total = funnel.segments.reduce((sum, segment) => sum + segment.count, 0);
  if (total === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-body text-app-ink">{funnel.lead}</p>
      <div className="flex h-2 w-full overflow-hidden rounded-full bg-app-chip" aria-hidden="true">
        {funnel.segments.map((segment) => (
          <span
            key={segment.key}
            className={BAR_TONES[segment.key]}
            style={{ width: `${(segment.count / total) * 100}%` }}
          />
        ))}
      </div>
      <ul className="flex flex-wrap gap-2">
        {funnel.segments.map((segment) => {
          const pressed = selected === segment.key;
          const opens = segment.statuses.length > 0 && segment.count > 0;
          return (
            <li key={segment.key}>
              <button
                type="button"
                disabled={!opens}
                aria-pressed={opens ? pressed : undefined}
                onClick={() => onSelect(pressed ? null : segment.key)}
                className={`rounded-control px-2 py-1 text-caption tabular-nums disabled:text-app-faint ${pressed ? "bg-app-brand text-app-on-brand" : "bg-app-chip text-app-ink"}`}
              >
                {segment.count} {segment.label.toLowerCase()}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
