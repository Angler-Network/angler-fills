import type Decimal from "decimal.js";
import { parseDecimal, ratioToBps, toDecimalString } from "@/lib/shared/money";
import type { CostRow } from "../swaps/row-types";

/**
 * The range a swap's cost could take inside the minutes its market prices were read from: each side priced anywhere
 * between its candle's low and high. The lowest cost pays at the low of what was sold and gets the high of what was
 * bought; the highest the other way round. The network fee is in both. In bps of the value paid at the market price.
 * Null when a candle's range is not in the answer. It bounds the movement inside the minute only: a pool whose candles
 * sit off the price a swap meets on chain moves the whole range, and this does not show that.
 */
export function costBand(row: CostRow): { lowBps: string; highBps: string } | null {
  const sold = row.soldBenchmark;
  const bought = row.boughtBenchmark;
  if (sold.low === undefined || sold.high === undefined || bought.low === undefined || bought.high === undefined) {
    return null;
  }
  const soldAmount = parseDecimal(row.swap.sold.amount);
  const boughtAmount = parseDecimal(row.swap.bought.amount);
  const fee = row.networkFee.status === "priced" ? parseDecimal(row.networkFee.usd) : parseDecimal("0");
  const valueIn = parseDecimal(row.valueIn);
  const bps = (paid: Decimal, got: Decimal) => ratioToBps(paid.minus(got).plus(fee), valueIn);
  const low = bps(soldAmount.times(sold.low), boughtAmount.times(bought.high));
  const high = bps(soldAmount.times(sold.high), boughtAmount.times(bought.low));
  return { lowBps: toDecimalString(low), highBps: toDecimalString(high) };
}
