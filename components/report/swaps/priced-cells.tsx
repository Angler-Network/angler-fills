import { formatRate, formatTokenAmount, formatTokenPrice, formatUsd, formatInteger } from "@/lib/shared/format";
import { Badge } from "@/components/ui/badge";
import { exactValues, marketRatio } from "@/lib/shared/market/exact-values";
import { FEE_NOT_READ_LABEL } from "@/lib/report/view/swaps/swap-state";
import { assumedUnitText } from "@/lib/report/view/swaps/unit-bound-text";
import { shortAddress } from "@/lib/solana/tokens";
import type { CostRow } from "@/lib/report/view/swaps/row-types";
import { BenchmarkLine } from "./benchmark-line";
import { useCostTone } from "../cost-levels";
import { ThinLiquidityCell } from "./thin-liquidity-cell";
import { ExactValues } from "@/components/ui/exact-values";

export const PRICED_COLUMNS = 5;
/** Transaction, sold and bought, then the priced cells. */
export const TABLE_COLUMNS = PRICED_COLUMNS + 3;

type PricedCellsProps = {
  row: CostRow;
  /** The symbols Coingecko gives the tokens; a token without one is named by its shortened mint. */
  symbols: Readonly<Record<string, string>>;
};

type PricedFee = Extract<CostRow["networkFee"], { status: "priced" }>;

/** The base fee (per signature) and the priority fee of a priced fee, at the same SOL price as the whole fee. */
function FeeParts({ parts }: { parts: PricedFee["parts"] }) {
  if (parts === null || parts === undefined) {
    return <div className="text-caption text-app-faint">Base and priority not split: signatures not read</div>;
  }
  return (
    <div className="text-caption text-app-muted tabular-nums">
      Base <span title={parts.baseUsd}>{formatUsd(parts.baseUsd)}</span>, priority{" "}
      <span title={parts.priorityUsd}>{formatUsd(parts.priorityUsd)}</span>
    </div>
  );
}

function NetworkFee({ fee, swapTimestamp }: { fee: CostRow["networkFee"]; swapTimestamp: number }) {
  if (fee.status === "unavailable") {
    return (
      <>
        <Badge tone="warn">{FEE_NOT_READ_LABEL}</Badge>
        <div className="text-caption text-app-faint">
          {fee.reason === "rpc_limited"
            ? "The Solana RPC limited the read; not in the cost. Reload the report to retry"
            : "The transaction could not be read; not in the cost"}
        </div>
      </>
    );
  }
  if (fee.status === "counted_on_another_swap") {
    return (
      <>
        <Badge tone="neutral">Fee on another swap</Badge>
        <div className="text-caption text-app-faint tabular-nums">
          This transaction paid {formatInteger(Number(fee.lamports))} lamports once, counted on another swap of it
        </div>
      </>
    );
  }
  return (
    <>
      <div className="tabular-nums" title={fee.usd}>
        {formatUsd(fee.usd)}
      </div>
      <div className="text-caption text-app-muted tabular-nums">{formatInteger(Number(fee.lamports))} lamports</div>
      <FeeParts parts={fee.parts} />
      <BenchmarkLine label="SOL" benchmark={fee.solBenchmark} swapTimestamp={swapTimestamp} />
      <div className="text-caption text-app-faint" title={fee.solPool.address}>
        SOL pool {fee.solPool.name}
      </div>
    </>
  );
}

/** The cells that make a swap with a cost checkable: fill, benchmarks, fee, cost and the thin-liquidity flag. */
export function PricedCells({ row, symbols }: PricedCellsProps) {
  const { swap } = row;
  const unitText = assumedUnitText(row);
  const tone = useCostTone();
  return (
    <>
      <td className="px-3 py-2">
        <div className="tabular-nums">
          <span>{formatTokenAmount(row.fillPrice)}</span>{" "}
          <span className="text-caption text-app-muted">
            <span title={swap.sold.address}>{symbols[swap.sold.address] ?? shortAddress(swap.sold.address)}</span> per{" "}
            <span title={swap.bought.address}>{symbols[swap.bought.address] ?? shortAddress(swap.bought.address)}</span>
          </span>
        </div>
        <div className="text-caption text-app-muted tabular-nums">Market {formatTokenAmount(marketRatio(row))}</div>
        {swap.executedSoldPriceUsd !== null && swap.executedBoughtPriceUsd !== null && (
          <div className="text-caption text-app-faint tabular-nums">
            Executed USD {formatTokenPrice(swap.executedSoldPriceUsd)} / {formatTokenPrice(swap.executedBoughtPriceUsd)}
            , shown only
          </div>
        )}
      </td>
      <td className="px-3 py-2">
        <div className="flex flex-col gap-2">
          <BenchmarkLine label="Sold token" benchmark={row.soldBenchmark} swapTimestamp={swap.timestamp} />
          <BenchmarkLine label="Bought token" benchmark={row.boughtBenchmark} swapTimestamp={swap.timestamp} />
        </div>
      </td>
      <td className="px-3 py-2">
        <NetworkFee fee={row.networkFee} swapTimestamp={swap.timestamp} />
      </td>
      <td className="px-3 py-2">
        <div className={`text-setting-title tabular-nums ${tone.rate(row.costBps)}`} title={row.totalCost}>
          {formatUsd(row.totalCost)}
        </div>
        <div className="text-caption text-app-muted tabular-nums" title={row.costBps}>
          {formatRate(row.costBps)}
        </div>
        {unitText !== null && <div className="text-caption text-app-warn tabular-nums">{unitText}</div>}
        {row.status === "unreliable_market_price" && (
          <div className="mt-1">
            <Badge tone="warn">Unreliable price</Badge>
            <div className="text-caption text-app-warn">Not in totals: market price unreliable</div>
          </div>
        )}
        <ExactValues entries={exactValues(row)} />
        <div className="text-caption text-app-faint tabular-nums">
          Sold worth {formatUsd(row.valueIn)}, bought worth {formatUsd(row.valueOut)}, price cost{" "}
          {formatUsd(row.priceCost)}
        </div>
      </td>
      <ThinLiquidityCell thin={row.thinLiquidity} />
    </>
  );
}
