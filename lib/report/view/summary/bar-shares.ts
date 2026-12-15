import type Decimal from "decimal.js";
import { parseDecimal } from "../../../shared/money";

const FULL_BAR_PERCENT = 100;
const PERCENT_PLACES = 1;

/** Bar widths in percent for a list of total costs: the largest absolute cost fills the bar. Display only, never summed. */
export function barPercents(totalCosts: readonly string[]): string[] {
  const absolute = totalCosts.map((cost) => parseDecimal(cost).abs());
  const largest = absolute.reduce<Decimal | null>((max, cost) => (max === null || cost.gt(max) ? cost : max), null);
  return absolute.map((cost) =>
    largest === null || !largest.gt(0) ? "0" : cost.div(largest).times(FULL_BAR_PERCENT).toFixed(PERCENT_PLACES),
  );
}
