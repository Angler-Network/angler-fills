import { Notice } from "@/components/ui/notice";
import type { QueryState } from "@/hooks/use-api-query";
import { HISTOGRAM_BUCKETS, type NewsProfile } from "@/lib/headline/profile";
import { IMPORTANCE_MAX, IMPORTANCE_MIN } from "@/lib/headline/types";
import { MS_PER_DAY } from "@/lib/time";

type ImportanceHistogramProps = {
  profile: QueryState<NewsProfile>;
  /** The minimum as typed: the bars it does not reach are dimmed. */
  value: string;
  onChange: (value: string) => void;
};

const WIDTH = IMPORTANCE_MAX / HISTOGRAM_BUCKETS;

function bucketLabel(index: number): string {
  return `${index * WIDTH} to ${index === HISTOGRAM_BUCKETS - 1 ? IMPORTANCE_MAX : (index + 1) * WIDTH - 1}`;
}

function clamped(value: string): number {
  const number = Number(value);
  return value.trim() === "" || Number.isNaN(number)
    ? IMPORTANCE_MIN
    : Math.min(IMPORTANCE_MAX, Math.max(IMPORTANCE_MIN, Math.round(number)));
}

function Caption({ data }: { data: NewsProfile }) {
  const days = Math.round((Date.parse(data.window.to) - Date.parse(data.window.from)) / MS_PER_DAY);
  if (data.unavailable !== null || data.highest === null) return null;
  const floor = data.floor > 0 ? ` The demo recorded importance ${data.floor} and above.` : "";
  return (
    <p className="text-caption text-app-muted">
      {data.highest} is the highest importance among {data.total} {data.total === 1 ? "headline" : "headlines"} in the
      last {days} days.{floor}
    </p>
  );
}

/** The token's headlines by importance, with the slider under them: the user sees what a minimum would keep. */
export function ImportanceHistogram({ profile, value, onChange }: ImportanceHistogramProps) {
  const minimum = clamped(value);
  if (profile.status === "idle") return null;
  if (profile.status === "loading") return <Notice size="caption">Reading the headlines of this token…</Notice>;
  if (profile.status === "error") return <Notice size="caption">{profile.message}</Notice>;
  const { data } = profile;
  const tallest = Math.max(1, ...data.buckets);
  const description = data.buckets
    .flatMap((count, index) => (count === 0 ? [] : [`${bucketLabel(index)}: ${count}`]))
    .join(", ");
  return (
    <div className="flex flex-col gap-1.5">
      {data.total > 0 && (
        <div role="img" aria-label={`Headlines by importance. ${description}`} className="flex h-12 items-end gap-0.5">
          {data.buckets.map((count, index) => (
            <span
              key={index}
              title={`${bucketLabel(index)}: ${count}`}
              style={{ height: `${Math.max(count === 0 ? 0 : 6, (count / tallest) * 100)}%` }}
              className={`flex-1 rounded-t-sm ${(index + 1) * WIDTH > minimum ? "bg-app-ink" : "bg-app-hairline-strong"}`}
            />
          ))}
        </div>
      )}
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
      <Caption data={data} />
    </div>
  );
}
