import { Money, parseDecimal, parsePositiveDecimal, toDecimalString } from "@/lib/money";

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
