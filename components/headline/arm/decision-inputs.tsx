import type { Evaluation } from "@/lib/headline/arm/trigger/evaluate-trigger";
import { guardRows } from "@/lib/headline/view/arm/guard-view";
import { fromBaseUnits } from "@/lib/shared/base-units";
import { formatUsd } from "@/lib/shared/format";
import { routeLabels } from "@/lib/jupiter/schema";
import { USDC } from "@/lib/solana/tokens";

type RowsProps = { evaluation: Evaluation };

/** The Jupiter quote of a trigger, as rows of a `dl`: what it pays and the route. Nothing when no quote was asked for. */
export function QuoteRows({ evaluation }: RowsProps) {
  const { quote } = evaluation;
  if (quote === null) return null;
  return (
    <>
      <dt className="text-app-muted">Quote: pay</dt>
      <dd className="text-right tabular-nums text-app-ink">
        {fromBaseUnits(quote.inAmount, USDC.decimals)} {USDC.symbol}{" "}
        {evaluation.payPriceUsd === null
          ? "(Coingecko gives no USDC price: counted at $1)"
          : `at ${formatUsd(evaluation.payPriceUsd)}`}
      </dd>
      <dt className="text-app-muted">Quote route</dt>
      <dd className="text-right text-app-ink">{routeLabels(quote).join(", ") || "not named"}</dd>
    </>
  );
}

/** The inputs of the guard's decision, as rows of a `dl`, so a reader can redo it. */
export function GuardRows({ evaluation }: RowsProps) {
  return guardRows(evaluation.guard, evaluation.costPoolName).map((row) => (
    <div key={row.label} className="contents">
      <dt className="text-app-muted">{row.label}</dt>
      <dd className="text-right tabular-nums text-app-ink">{row.value}</dd>
    </div>
  ));
}
