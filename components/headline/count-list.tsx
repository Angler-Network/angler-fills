type Count = { label: string; value: number; hint: string };

type CountListProps = {
  title: string;
  counts: readonly Count[];
};

/** Counts that explain a result, not the result: one line each, so nine of them do not read like nine headline figures. */
export function CountList({ title, counts }: CountListProps) {
  return (
    <div className="mt-4 flex flex-col gap-1">
      <h3 className="text-caption font-medium text-app-muted">{title}</h3>
      <dl className="grid gap-x-8 md:grid-cols-2">
        {counts.map((count) => (
          <div key={count.label} className="grid grid-cols-[1fr_auto] gap-x-3 border-b border-app-hairline py-2">
            <dt className="text-control text-app-ink">{count.label}</dt>
            <dd className="col-start-2 row-span-2 row-start-1 self-center text-metric-lg tabular-nums text-app-ink">
              {count.value}
            </dd>
            <dd className="text-caption text-app-faint">{count.hint}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
