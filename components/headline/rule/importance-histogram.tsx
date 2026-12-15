import { Notice } from "@/components/ui/notice";
import type { QueryState } from "@/hooks/use-api-query";
import { formatCount } from "@/lib/shared/format";
import { countAtOrAbove, HISTOGRAM_BUCKETS, type NewsProfile } from "@/lib/headline/schema/profile";
import { IMPORTANCE_MAX, IMPORTANCE_MIN } from "@/lib/headline/types";
import { MS_PER_DAY } from "@/lib/shared/time";

type ImportanceHistogramProps = {
  profile: QueryState<NewsProfile>;
  /** The minimum as typed: the bars it keeps are drawn in the accent colour. */
  value: string;
  onChange: (value: string) => void;
};

const WIDTH = IMPORTANCE_MAX / HISTOGRAM_BUCKETS;
const AXIS = Array.from({ length: HISTOGRAM_BUCKETS + 1 }, (_, index) => index * WIDTH);
const LOWEST_BAR_PERCENT = 6;

function bucketLabel(index: number): string {
  return `${index * WIDTH} to ${index === HISTOGRAM_BUCKETS - 1 ? IMPORTANCE_MAX : (index + 1) * WIDTH - 1}`;
}

function clamped(value: string): number {
  const number = Number(value);
  return value.trim() === "" || Number.isNaN(number)
    ? IMPORTANCE_MIN
    : Math.min(IMPORTANCE_MAX, Math.max(IMPORTANCE_MIN, Math.round(number)));
}

const days = (data: NewsProfile) =>
  Math.round((Date.parse(data.window.to) - Date.parse(data.window.from)) / MS_PER_DAY);

/**
 * The token's headlines by importance over the window, with the slider under them. Each bar shows its count and sets
 * the minimum to its start on a click; the bars the minimum keeps are in the accent colour, and one line says how many
 * headlines the rule keeps.
 */
export function ImportanceHistogram({ profile, value, onChange }: ImportanceHistogramProps) {
  const minimum = clamped(value);
  if (profile.status === "idle") return null;
  if (profile.status === "loading") return <Notice size="caption">Reading the headlines of this token…</Notice>;
  if (profile.status === "error") return <Notice size="caption">{profile.message}</Notice>;
  const { data } = profile;
  const tallest = Math.max(1, ...data.buckets);
  const kept = countAtOrAbove(data.byImportance, minimum);
  const floor =
    data.floor === 0
      ? ""
      : data.provenance.mode === "demo"
        ? ` The demo recorded importance ${data.floor} and above.`
        : ` Counted from importance ${data.floor}: the news of a company is read from there.`;
  return (
    <div className="flex flex-col gap-1.5">
      <p id="histogram-title" className="text-caption text-app-muted">
        Headlines of {data.token.symbol} by importance, last {days(data)} days
        {data.highest !== null && ` · highest ${data.highest}`}
      </p>
      {data.total > 0 && (
        <div role="group" aria-labelledby="histogram-title" className="flex h-16 items-end gap-0.5">
          {data.buckets.map((count, index) => {
            const start = index * WIDTH;
            const keeps = (index + 1) * WIDTH > minimum;
            const label = `${bucketLabel(index)}: ${formatCount(count, "headline")}`;
            return (
              <button
                key={start}
                type="button"
                title={`${label}. Click to set the minimum to ${start}.`}
                aria-label={`${label}. Set the minimum to ${start}`}
                onClick={() => onChange(String(start))}
                className="accent-focus group flex h-full flex-1 flex-col items-center justify-end gap-0.5 rounded-t-sm"
              >
                {count > 0 && (
                  <span className="text-[10px] leading-none tabular-nums text-app-muted group-hover:text-app-ink group-focus-visible:text-app-ink">
                    {count}
                  </span>
                )}
                <span
                  style={{ height: `${count === 0 ? 0 : Math.max(LOWEST_BAR_PERCENT, (count / tallest) * 100)}%` }}
                  className={`w-full rounded-t-sm transition-colors ${keeps ? "bg-app-accent" : "bg-app-hairline-strong"} group-hover:opacity-80`}
                />
              </button>
            );
          })}
        </div>
      )}
      <div aria-hidden className="relative h-3 text-[10px] tabular-nums text-app-faint">
        {AXIS.map((tick) => (
          <span
            key={tick}
            className="absolute -translate-x-1/2 first:translate-x-0 last:-translate-x-full"
            style={{ left: `${tick}%` }}
          >
            {tick}
          </span>
        ))}
      </div>
      <input
        type="range"
        min={IMPORTANCE_MIN}
        max={IMPORTANCE_MAX}
        step={1}
        value={minimum}
        aria-label="Importance slider"
        onChange={(event) => onChange(event.target.value)}
        className="w-full accent-focus"
      />
      {data.unavailable === null && (
        <p aria-live="polite" className="text-caption tabular-nums text-app-ink">
          Your rule: {formatCount(kept, "headline")} at importance {minimum} or more, of {data.total}.{floor}
        </p>
      )}
    </div>
  );
}
