import { formatDecimal } from "../../money";

/** Swap costs are small: two places would show most of them as $0.00. Every USD figure of the report uses these places. */
export const USD_PLACES = 4;

/** Pool liquidity is large and approximate: whole dollars. */
export const LIQUIDITY_USD_PLACES = 0;

/** An invalid-amount row can hold text that is not a decimal at all: show it as it is. */
export function formatAmount(amount: string): string {
  try {
    return formatDecimal(amount);
  } catch {
    return amount;
  }
}
