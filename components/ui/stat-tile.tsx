type StatTileProps = {
  label: string;
  value: string;
  /** What the figure counts or leaves out, so a reader can tell where it comes from. */
  hint: string;
  valueClassName?: string;
};

export function StatTile({ label, value, hint, valueClassName = "text-app-ink" }: StatTileProps) {
  return (
    <div className="flex flex-col gap-1 rounded-inset bg-app-chip p-3">
      <dt className="text-caption text-app-muted">{label}</dt>
      <dd className={`text-metric-lg tabular-nums ${valueClassName}`}>{value}</dd>
      <dd className="text-caption text-app-faint">{hint}</dd>
    </div>
  );
}
