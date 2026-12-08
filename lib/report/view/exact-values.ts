import { formatUtcMinute } from "./format-time";
import { ruleLabel } from "./labels";
import { parseDecimal, toDecimalString } from "../../money";
import { ageText } from "./unreliable-text";
import type { CostRow } from "./row-types";

export type ExactValue = { label: string; value: string };

/** Sold token per bought token at the two market prices: the same unit as the fill price, so the two compare directly. */
export function marketRatio(row: CostRow): string {
  return toDecimalString(parseDecimal(row.boughtBenchmark.price).div(parseDecimal(row.soldBenchmark.price)));
}

function candleTime(benchmark: CostRow["soldBenchmark"], swapTimestamp: number): string {
  return `${formatUtcMinute(benchmark.candleTimestamp)}, ${ruleLabel(benchmark, swapTimestamp)}, ${ageText(benchmark.ageSeconds)}`;
}

/** Every figure of a priced row as the exact decimal string, so a reader can redo the row without rounding. */
export function exactValues(row: CostRow): ExactValue[] {
  const { networkFee, thinLiquidity, deviation } = row;
  return [
    { label: "Fill price, sold per bought", value: row.fillPrice },
    { label: "Market price, sold per bought", value: marketRatio(row) },
    { label: "Sold token price", value: row.soldBenchmark.price },
    { label: "Sold token price, candle time", value: candleTime(row.soldBenchmark, row.swap.timestamp) },
    { label: "Bought token price", value: row.boughtBenchmark.price },
    { label: "Bought token price, candle time", value: candleTime(row.boughtBenchmark, row.swap.timestamp) },
    ...(networkFee.status === "priced"
      ? [
          { label: "SOL price", value: networkFee.solBenchmark.price },
          { label: "SOL pool", value: `${networkFee.solPool.name} ${networkFee.solPool.address}` },
          { label: "Network fee", value: networkFee.usd },
        ]
      : []),
    { label: "Sold worth", value: row.valueIn },
    { label: "Bought worth", value: row.valueOut },
    { label: "Price cost", value: row.priceCost },
    { label: "Total cost", value: row.totalCost },
    { label: "Cost in bps", value: row.costBps },
    ...(thinLiquidity.tradeShare === null ? [] : [{ label: "Share of the pool", value: thinLiquidity.tradeShare }]),
    { label: "Deviation from the market price, bps", value: deviation.bps },
    { label: "Pool liquidity, today's value", value: thinLiquidity.poolLiquidityUsd ?? "unknown" },
  ];
}
