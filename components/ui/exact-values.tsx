import type { ExactValue } from "@/lib/report/view/exact-values";

type ExactValuesProps = {
  entries: readonly ExactValue[];
};

/** The unrounded figures behind a cell, for a reader who redoes the sum. */
export function ExactValues({ entries }: ExactValuesProps) {
  return (
    <details className="mt-1 text-label">
      <summary className="text-app-muted">Exact values</summary>
      <dl className="mt-1 flex flex-col gap-1">
        {entries.map(({ label, value }) => (
          <div key={label}>
            <dt className="text-app-muted">{label}</dt>
            <dd className="break-all font-mono text-app-faint">{value}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
