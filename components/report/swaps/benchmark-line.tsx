import { formatTokenPrice } from "@/lib/shared/format";
import { formatUtcMinute } from "@/lib/shared/format-time";
import { ruleLabel } from "@/lib/report/view/swaps/labels";
import { ageText } from "@/lib/report/view/swaps/unreliable-text";
import type { CostRow } from "@/lib/report/view/swaps/row-types";

type BenchmarkLineProps = {
  label: string;
  benchmark: CostRow["soldBenchmark"];
  swapTimestamp: number;
};

/** A market price with the rule that chose it and the candle it was read from. */
export function BenchmarkLine({ label, benchmark, swapTimestamp }: BenchmarkLineProps) {
  return (
    <div>
      <div className="tabular-nums">
        <span className="text-app-muted">{label} </span>
        <span title={benchmark.price}>{formatTokenPrice(benchmark.price)}</span>
      </div>
      <div className="text-caption text-app-faint">
        {ruleLabel(benchmark, swapTimestamp)}, candle {formatUtcMinute(benchmark.candleTimestamp)},{" "}
        {ageText(benchmark.ageSeconds)}
      </div>
    </div>
  );
}
