import { formatExact } from "@/lib/shared/format";
import type { ExactValue } from "@/lib/shared/market/exact-values";

type ExactValuesProps = {
  entries: readonly ExactValue[];
};

/** The figures behind a cell, for a reader who redoes the sum: a decimal shows 12 significant digits, the API keeps the rest. */
export function ExactValues({ entries }: ExactValuesProps) {
  return (
    <details className="mt-1 text-caption">
      <summary className="text-app-muted">Exact values</summary>
      <dl className="mt-1 flex flex-col gap-1">
        {entries.map(({ label, value }) => (
          <div key={label}>
            <dt className="text-app-muted">{label}</dt>
            <dd className="font-mono text-app-faint wrap-anywhere">{formatExact(value)}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
