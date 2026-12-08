import { formatUsdPrice } from "@/lib/money";
import { formatUtcMinute } from "@/lib/report/view/format-time";
import { RULE_LABELS } from "@/lib/report/view/labels";
import type { PricedRow } from "@/lib/report/view/row-types";

type BenchmarkLineProps = {
  label: string;
  benchmark: PricedRow["soldBenchmark"];
};

/** A market price with the rule that chose it and the candle it was read from. */
export function BenchmarkLine({ label, benchmark }: BenchmarkLineProps) {
  return (
    <div>
      <div className="tabular-nums">
        <span className="text-app-muted">{label} </span>
        <span title={benchmark.price}>{formatUsdPrice(benchmark.price)}</span>
      </div>
      <div className="text-label text-app-faint">
        {RULE_LABELS[benchmark.rule]}, candle {formatUtcMinute(benchmark.candleTimestamp)}
      </div>
    </div>
  );
}
