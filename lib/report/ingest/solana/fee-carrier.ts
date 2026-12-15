import { computeSwapCost, type SwapCost, type SwapCostParams } from "../../../shared/market/swap-cost";
import type { SwapMarketData } from "../../types";

/**
 * A route through several pools is several swaps of one transaction, and the transaction pays its fee once.
 * Every swap is first priced as if it carried the fee. Then the first swap of each transaction that got a price
 * keeps the fee, and the others are priced again without it, so the totals count the fee once. The carrier is
 * chosen after pricing: a first swap with no market price or an invalid amount must not take the fee out of the totals.
 * A transaction with no priced swap but an unreliable one lets its first unreliable swap carry the fee, so the fee is
 * shown once and counted once, in `unreliableNetworkFee`.
 */
export function assignFeeCarriers(
  rows: readonly SwapCost[],
  market: readonly (SwapMarketData | null)[],
  params: SwapCostParams,
): SwapCost[] {
  const carrierOf = new Map<string, number>();
  for (const status of ["priced", "unreliable_market_price"] as const) {
    rows.forEach((row, index) => {
      if (row.status === status && !carrierOf.has(row.swap.txSignature)) carrierOf.set(row.swap.txSignature, index);
    });
  }
  return rows.map((row, index) => {
    const carrier = carrierOf.get(row.swap.txSignature);
    const marketData = market[index];
    if (carrier === undefined || carrier === index || marketData === undefined || marketData === null) return row;
    return computeSwapCost({ ...row.swap, networkFeeCountedOnAnotherSwap: true }, marketData, params);
  });
}
