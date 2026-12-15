import type Decimal from "decimal.js";
import { parseDecimal, toDecimalString } from "../money";

export type ThinLiquidity = {
  /** Null when the pool liquidity is unknown or zero: the share cannot be computed. */
  flagged: boolean | null;
  tradeShare: string | null;
  poolLiquidityUsd: string | null;
  threshold: string;
};

/** The report and the swap card use this one comparison, so a trade is thin in both places or in neither. */
export function flagThinLiquidity(valueIn: Decimal, poolLiquidityUsd: string | null, threshold: string): ThinLiquidity {
  const liquidity = poolLiquidityUsd === null ? null : parseDecimal(poolLiquidityUsd);
  if (liquidity === null || !liquidity.gt(0)) {
    return { flagged: null, tradeShare: null, poolLiquidityUsd, threshold };
  }
  return {
    // value_in / liquidity >= threshold, compared as value_in >= threshold x liquidity so the boundary is exact.
    flagged: valueIn.gte(parseDecimal(threshold).times(liquidity)),
    tradeShare: toDecimalString(valueIn.div(liquidity)),
    poolLiquidityUsd,
    threshold,
  };
}
