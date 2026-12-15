import { Badge } from "@/components/ui/badge";
import type { PreTrade } from "@/hooks/swap/use-pre-trade";
import { formatPercent, formatRate, formatUsd } from "@/lib/shared/format";
import { costLevel, type CostLevel, type CostLevels } from "@/lib/pretrade/cost-level";

type PricedCost = Extract<NonNullable<PreTrade["cost"]>, { status: "priced" }>;

/** "$0.80 0.80% (80.0 bps)", or the rate alone when the trade has no value in USD. */
function amountText({ totalUsd }: PricedCost["expected"]): string | null {
  return totalUsd === null ? null : formatUsd(totalUsd);
}

const LEVEL_VIEW: Record<CostLevel, { tone: "good" | "warn" | "bad"; text: string; border: string }> = {
  low: { tone: "good", text: "Low cost", border: "border-app-hairline" },
  medium: { tone: "warn", text: "Medium cost", border: "border-app-warn" },
  high: { tone: "bad", text: "High cost", border: "border-app-danger" },
};

type CostStripProps = {
  cost: PricedCost;
  liquidity: PreTrade["liquidity"];
  levels: CostLevels;
};

/**
 * The all-in cost of the swap as the first thing after the amount: how much, how bad, its three parts and the worst case,
 * from Jupiter quotes of the pair (at the trade's size, and at about one dollar each way). The rows are under Details.
 */
export function CostStrip({ cost, liquidity, levels }: CostStripProps) {
  const thin = liquidity?.flagged === true;
  const level = LEVEL_VIEW[costLevel(cost.expected.totalBps, thin, levels)];
  return (
    <section aria-label="Cost estimate" className={`flex flex-col gap-1 rounded-inset border p-3 ${level.border}`}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-caption text-app-muted">Cost of this swap</h3>
        <Badge tone={level.tone}>{level.text}</Badge>
      </div>
      <p className="text-metric-lg tabular-nums text-app-ink">
        {amountText(cost.expected) ?? formatRate(cost.expected.totalBps)}{" "}
        {cost.expected.totalUsd !== null && (
          <span className="text-control text-app-muted">{formatRate(cost.expected.totalBps)}</span>
        )}
      </p>
      <p className="text-caption tabular-nums text-app-muted">
        Worst case {amountText(cost.worstCase) ?? formatRate(cost.worstCase.totalBps)} if the price slips to your limit
      </p>
      <p className="text-caption tabular-nums text-app-muted">
        All in: size impact {formatRate(cost.expected.impactBps)}, pool fees and spread{" "}
        {formatRate(cost.expected.spreadBps)}, network fee {formatRate(cost.expected.networkFeeBps)} with its priority
        fee. Measured against the arrival mid of two $1 quotes, one each way, as the guard and the backtest count a
        swap.
      </p>
      {thin && liquidity.tradeShare !== null && (
        <p role="alert" className="text-caption text-app-danger">
          Thin pool: this trade is {formatPercent(liquidity.tradeShare)} of it. Expect a worse fill, or trade a smaller
          amount.
        </p>
      )}
    </section>
  );
}

export type SwapButtonView = { text: string; danger: boolean };

/** The label of the swap button: at HIGH it says what the swap costs, and turns red. */
export function swapButtonText(
  cost: PreTrade["cost"],
  liquidity: PreTrade["liquidity"],
  levels: CostLevels,
): SwapButtonView {
  if (cost?.status !== "priced") return { text: "Swap", danger: false };
  const danger = costLevel(cost.expected.totalBps, liquidity?.flagged === true, levels) === "high";
  const costs = amountText(cost.expected) ?? formatRate(cost.expected.totalBps);
  return { text: danger ? `Swap anyway: costs ${costs}` : "Swap", danger };
}
