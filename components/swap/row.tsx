type RowProps = {
  label: string;
  children: string;
};

/** The label wraps and the value never shrinks, so a value stays whole in a 24rem card on a phone. */
export function Row({ label, children }: RowProps) {
  return (
    <div className="flex items-start justify-between gap-2 text-label">
      <span className="min-w-0 text-app-muted">{label}</span>
      <span className="shrink-0 text-right tabular-nums text-app-ink">{children}</span>
    </div>
  );
}
