import { formatPercent, formatUsd } from "@/lib/money";
import { LIQUIDITY_USD_PLACES } from "@/lib/report/view/display";
import type { PricedRow } from "@/lib/report/view/row-types";

type ThinLiquidityCellProps = {
  thin: PricedRow["thinLiquidity"];
};

function verdict(flagged: boolean | null): { text: string; className: string } {
  if (flagged === null) return { text: "Liquidity unknown", className: "text-app-muted" };
  return flagged
    ? { text: "Thin liquidity", className: "text-app-down" }
    : { text: "Not thin", className: "text-app-muted" };
}

/** The flag with its inputs. Coingecko gives the pool's liquidity now, so the cell says so. */
export function ThinLiquidityCell({ thin }: ThinLiquidityCellProps) {
  const { text, className } = verdict(thin.flagged);
  return (
    <td className="px-3 py-2">
      <div className={className}>{text}</div>
      {thin.tradeShare !== null && (
        <div className="text-label text-app-muted tabular-nums" title={thin.tradeShare}>
          {formatPercent(thin.tradeShare)} of the pool, flag from {formatPercent(thin.threshold)}
        </div>
      )}
      <div className="text-label text-app-faint tabular-nums">
        {thin.poolLiquidityUsd === null
          ? "No pool liquidity from Coingecko"
          : `Current pool liquidity ${formatUsd(thin.poolLiquidityUsd, LIQUIDITY_USD_PLACES)}, not at the swap's time`}
      </div>
    </td>
  );
}
