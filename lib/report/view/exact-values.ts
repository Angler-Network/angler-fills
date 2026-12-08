import { parseDecimal, toDecimalString } from "../../money";
import type { PricedRow } from "./row-types";

export type ExactValue = { label: string; value: string };

const SCALED_UNIT_TEXT = {
  converted:
    "The transaction's balance change shows Coingecko reports this token's raw amounts and prices. They are shown as the wallet shows them: amount x multiplier, price / multiplier. The USD values are the same.",
  converted_assumed:
    "The transaction's balance change could not settle which unit Coingecko's amounts are in (a route that returns to the same token nets to zero). They are taken as raw, as most of Coingecko's pools report them, and shown as amount x multiplier, price / multiplier. If this pool reports the wallet's units, divide by the multiplier. The USD values are the same either way.",
  already_ui:
    "The transaction's balance change shows Coingecko already reports this pool in the wallet's units, so nothing was changed.",
} as const;

const AS_READ_TEXT =
  "The mint keeps no history of its multiplier, so this is the one read today. It may differ from the one the wallet showed at the swap's time.";

const NOT_READ_TEXT =
  "The mint could not be read, so this swap's amounts and prices are shown as Coingecko reports them. They may be in raw units, not the wallet's.";

/** The multiplier of each scaled token (Token-2022 scaled UI amount), its source, and what was done with the amounts. */
function scaledUiValues(row: PricedRow): ExactValue[] {
  return (row.swap.scaledUi ?? []).flatMap((entry) =>
    entry.unit === "not_read"
      ? [{ label: "Token multiplier", value: `Multiplier not read, mint ${entry.mint}. ${NOT_READ_TEXT}` }]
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
export function marketRatio(row: PricedRow): string {
  return toDecimalString(parseDecimal(row.boughtBenchmark.price).div(parseDecimal(row.soldBenchmark.price)));
}

/** Every figure of a priced row as the exact decimal string, so a reader can redo the row without rounding. */
export function exactValues(row: PricedRow): ExactValue[] {
  const { networkFee, thinLiquidity } = row;
  return [
    ...scaledUiValues(row),
    { label: "Fill price, sold per bought", value: row.fillPrice },
    { label: "Market price, sold per bought", value: marketRatio(row) },
    { label: "Sold token price", value: row.soldBenchmark.price },
    { label: "Bought token price", value: row.boughtBenchmark.price },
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
    ...(thinLiquidity.poolLiquidityUsd === null
      ? []
      : [{ label: "Pool liquidity", value: thinLiquidity.poolLiquidityUsd }]),
  ];
}
