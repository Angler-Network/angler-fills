type RowProps = {
  label: string;
  children: string;
};

export function Row({ label, children }: RowProps) {
  return (
    <div className="flex items-center justify-between gap-2 text-label">
      <span className="text-app-muted">{label}</span>
      <span className="truncate text-right tabular-nums text-app-ink">{children}</span>
    </div>
  );
}
