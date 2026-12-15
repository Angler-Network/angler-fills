import { formatPercent, formatUsdWhole } from "@/lib/shared/format";
import { Badge } from "@/components/ui/badge";
import type { CostRow } from "@/lib/report/view/swaps/row-types";

type ThinLiquidityCellProps = {
  thin: CostRow["thinLiquidity"];
};

function verdict(flagged: boolean | null): { text: string; tone: "neutral" | "good" | "bad" } {
  if (flagged === null) return { text: "Liquidity unknown", tone: "neutral" };
  return flagged ? { text: "Thin", tone: "bad" } : { text: "Not thin", tone: "good" };
}

/** The flag with its inputs. Coingecko gives the pool's liquidity now, so the cell says so. */
export function ThinLiquidityCell({ thin }: ThinLiquidityCellProps) {
  const { text, tone } = verdict(thin.flagged);
  return (
    <td className="px-3 py-2">
      <Badge tone={tone}>{text}</Badge>
      {thin.tradeShare !== null && (
        <div className="text-caption text-app-muted tabular-nums" title={thin.tradeShare}>
          {formatPercent(thin.tradeShare)} of the pool, flag from {formatPercent(thin.threshold)}
        </div>
      )}
      <div className="text-caption text-app-faint tabular-nums">
        {thin.poolLiquidityUsd === null
          ? "No pool liquidity from Coingecko"
          : `Current pool liquidity ${formatUsdWhole(thin.poolLiquidityUsd)}, not at the swap's time`}
      </div>
    </td>
  );
}
