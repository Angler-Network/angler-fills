import { exactValues } from "@/lib/report/view/exact-values";
import type { PricedRow } from "@/lib/report/view/row-types";

type ExactValuesProps = {
  row: PricedRow;
};

export function ExactValues({ row }: ExactValuesProps) {
  return (
    <details className="mt-1 text-label">
      <summary className="text-app-muted">Exact values</summary>
      <dl className="mt-1 flex flex-col gap-1">
        {exactValues(row).map(({ label, value }) => (
          <div key={label}>
            <dt className="text-app-muted">{label}</dt>
            <dd className="break-all font-mono text-app-faint">{value}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
