import { formatBps, formatDecimal, formatUsd, formatUsdPrice } from "@/lib/money";
import { ROW_USD_PLACES } from "@/lib/report/view/display";
import type { PricedRow } from "@/lib/report/view/row-types";
import { BenchmarkLine } from "./benchmark-line";
import { costTextClass } from "./cost-tone";
import { ThinLiquidityCell } from "./thin-liquidity-cell";

export const PRICED_COLUMNS = 5;

type PricedCellsProps = {
  row: PricedRow;
};

function NetworkFee({ fee }: { fee: PricedRow["networkFee"] }) {
  if (fee.status === "unavailable") {
    return (
      <>
        <div className="text-app-muted">Unavailable</div>
        <div className="text-label text-app-faint">The transaction could not be read; not in the cost</div>
      </>
    );
  }
  if (fee.status === "counted_on_another_swap") {
    return (
      <>
        <div className="text-app-muted">Counted on another swap</div>
        <div className="text-label text-app-faint tabular-nums">
          This transaction paid {fee.lamports} lamports once; its first swap carries the fee
        </div>
      </>
    );
  }
  return (
    <>
      <div className="tabular-nums" title={fee.usd}>
        {formatUsd(fee.usd, ROW_USD_PLACES)}
      </div>
      <div className="text-label text-app-muted tabular-nums">{fee.lamports} lamports</div>
      <BenchmarkLine label="SOL" benchmark={fee.solBenchmark} />
    </>
  );
}

/** The cells that make a priced swap checkable: fill, benchmarks, fee, cost and the thin-liquidity flag. */
export function PricedCells({ row }: PricedCellsProps) {
  const { swap } = row;
  return (
    <>
      <td className="px-3 py-2">
        <div className="tabular-nums" title={row.fillPrice}>
          {formatDecimal(row.fillPrice)}
        </div>
        <div className="text-label text-app-muted">sold per bought token</div>
        {swap.executedSoldPriceUsd !== null && swap.executedBoughtPriceUsd !== null && (
          <div className="text-label text-app-faint tabular-nums">
            Executed USD {formatUsdPrice(swap.executedSoldPriceUsd)} / {formatUsdPrice(swap.executedBoughtPriceUsd)},
            shown only
          </div>
        )}
      </td>
      <td className="px-3 py-2">
        <div className="flex flex-col gap-2">
          <BenchmarkLine label="Sold token" benchmark={row.soldBenchmark} />
          <BenchmarkLine label="Bought token" benchmark={row.boughtBenchmark} />
        </div>
      </td>
      <td className="px-3 py-2">
        <NetworkFee fee={row.networkFee} />
      </td>
      <td className="px-3 py-2">
        <div className={`text-title tabular-nums ${costTextClass(row.totalCost)}`} title={row.totalCost}>
          {formatUsd(row.totalCost, ROW_USD_PLACES)}
        </div>
        <div className="text-label text-app-muted tabular-nums" title={row.costBps}>
          {formatBps(row.costBps)}
        </div>
        <div className="text-label text-app-faint tabular-nums">
          Sold worth {formatUsd(row.valueIn, ROW_USD_PLACES)}, bought worth {formatUsd(row.valueOut, ROW_USD_PLACES)},
          price cost {formatUsd(row.priceCost, ROW_USD_PLACES)}
        </div>
      </td>
      <ThinLiquidityCell thin={row.thinLiquidity} />
    </>
  );
}
