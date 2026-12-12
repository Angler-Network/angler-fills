type RowProps = {
  label: string;
  children: string;
};

/** The label wraps and the value keeps its text whole; a value with no break point wraps instead of leaving the card. */
export function Row({ label, children }: RowProps) {
  return (
    <div className="flex items-start justify-between gap-2 text-caption">
      <span className="min-w-0 text-app-muted">{label}</span>
      <span className="max-w-[65%] shrink-0 break-all text-right tabular-nums text-app-ink">{children}</span>
    </div>
  );
}
