import { LAMPORTS_PER_SIGNATURE } from "@/lib/solana/transaction/fee-parts";
import { formatUtcMinute } from "../format-time";
import { ruleLabel } from "../../report/view/swaps/labels";
import { parseDecimal, toDecimalString } from "../money";
import { ageText } from "../../report/view/swaps/unreliable-text";
import type { CostRow } from "../../report/view/swaps/row-types";

export type ExactValue = { label: string; value: string };

const SCALED_UNIT_TEXT = {
  converted:
    "The transaction's balance change shows Coingecko reports this token's raw amounts and prices. They are shown as the wallet shows them: amount x multiplier, price / multiplier. The USD values are the same.",
  converted_assumed:
    "The transaction's balance change could not settle which unit Coingecko's amounts are in (a route that returns to the same token nets to zero). They are taken as raw, as most of Coingecko's pools report them, and shown as amount x multiplier, price / multiplier. If this pool reports the wallet's units, divide by the multiplier: the worth of that side is then lower by its share of 1 - 1/multiplier, and the cost moves by that amount, so its sign can change. The row says the bound.",
  already_ui:
    "The transaction's balance change shows Coingecko already reports this pool in the wallet's units, so nothing was changed.",
} as const;

const AS_READ_TEXT =
  "The mint keeps no history of its multiplier, so this is the one read today. It may differ from the one the wallet showed at the swap's time.";

/** The multiplier of each scaled token (Token-2022 scaled UI amount), its source, and what was done with the amounts. */
function scaledUiValues(row: CostRow): ExactValue[] {
  return (row.swap.scaledUi ?? []).flatMap((entry) =>
    // A swap with a mint that was not read is not a cost row, so a cost row has none of these.
    entry.unit === "not_read"
      ? []
      : [
          {
            label: "Token multiplier",
            value: `${entry.multiplier}, mint ${entry.mint}, scaledUiAmountConfig read ${entry.readAt}${entry.basis === "as_read" ? `. ${AS_READ_TEXT}` : ""}`,
          },
          { label: "Amounts and prices", value: SCALED_UNIT_TEXT[entry.unit] },
        ],
  );
}

/** Sold token per bought token at the two market prices: the same unit as the fill price, so the two compare directly. */
export function marketRatio(row: CostRow): string {
  return toDecimalString(parseDecimal(row.boughtBenchmark.price).div(parseDecimal(row.soldBenchmark.price)));
}

function candleTime(benchmark: CostRow["soldBenchmark"], swapTimestamp: number): string {
  return `${formatUtcMinute(benchmark.candleTimestamp)}, ${ruleLabel(benchmark, swapTimestamp)}, ${ageText(benchmark.ageSeconds)}`;
}

/** The network fee as its base and priority parts, in lamports and USD, when the transaction's signatures were read. */
function feePartValues(fee: CostRow["networkFee"]): ExactValue[] {
  if (fee.status !== "priced" || fee.parts === null || fee.parts === undefined) return [];
  const { parts } = fee;
  return [
    { label: "Network fee, lamports", value: fee.lamports },
    { label: `Base fee, lamports (${LAMPORTS_PER_SIGNATURE} per signature)`, value: parts.baseLamports },
    { label: "Base fee", value: parts.baseUsd },
    { label: "Priority fee, lamports (the fee minus the base)", value: parts.priorityLamports },
    { label: "Priority fee", value: parts.priorityUsd },
  ];
}

/** Every figure of a priced row as the exact decimal string, so a reader can redo the row without rounding. */
export function exactValues(row: CostRow): ExactValue[] {
  const { networkFee, thinLiquidity, deviation } = row;
  return [
    ...scaledUiValues(row),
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
    ...feePartValues(networkFee),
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
