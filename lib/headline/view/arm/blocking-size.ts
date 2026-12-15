import { formatPercent, formatUsdSize, formatUsdWhole } from "@/lib/shared/format";
import { Money, parseDecimal, parsePositiveDecimal, toDecimalString } from "@/lib/shared/money";
import { poolLabel } from "../backtest/pool-label";

/**
 * The smallest whole-dollar size the guard calls thin in this pool: the trade share of the liquidity is "at or above"
 * `thinShare` of it, so this size is blocked at any cost limit. Null when the pool has no known liquidity or the share
 * is not a positive decimal.
 */
export function blockingSizeUsd(reserveUsd: string | null, thinShare: string): string | null {
  if (reserveUsd === null) return null;
  try {
    const reserve = parseDecimal(reserveUsd);
    const size = reserve.times(parsePositiveDecimal(thinShare)).ceil();
    return reserve.gt(0) && size.gt(0) ? toDecimalString(new Money(size)) : null;
  } catch {
    return null;
  }
}

/** A size the guard calls thin, with the pool whose liquidity it is a share of: the guard's own pool, the backtest's cost pool. */
export type BlockingSize = { sizeUsd: string; poolName: string; liquidityUsd: string; thinShare: string };

/** The blocking size on the pool the guard measures the thin share on. Null when that pool has no known liquidity. */
export function blockingSizeOn(
  pool: { name: string; dex: string | null; reserveInUsd: string | null },
  thinShare: string,
): BlockingSize | null {
  const sizeUsd = blockingSizeUsd(pool.reserveInUsd, thinShare);
  if (sizeUsd === null || pool.reserveInUsd === null) return null;
  return { sizeUsd, poolName: poolLabel(pool), liquidityUsd: pool.reserveInUsd, thinShare };
}

/** What the button that sets the blocking size does, with the pool and the liquidity the share is of. */
export function blockingSizeText(size: BlockingSize | null): string {
  if (size === null) return "Needs the pool's liquidity, which is not known for this token.";
  return `Sets the size to ${formatUsdSize(size.sizeUsd)}, ${formatPercent(size.thinShare)} of ${size.poolName} (${formatUsdWhole(size.liquidityUsd)} today), the share the guard calls thin, and runs the backtest again. Then replay a headline to see the guard block it.`;
}
