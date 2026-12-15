import { toDecimalString } from "@/lib/shared/money";
import type Decimal from "decimal.js";

const MOVE_PLACES = 4;
const QUARTILE = 0.25;
const MEDIAN = 0.5;

export type Spread = {
  /** Values behind the figures below. */
  n: number;
  /** Null when there is no value. */
  median: string | null;
  q1: string | null;
  q3: string | null;
};

/** The quantile `share` (0 to 1) of ascending values, by linear interpolation between the two nearest ones. */
function quantile(sorted: readonly Decimal[], share: number): Decimal {
  const position = (sorted.length - 1) * share;
  const low = Math.floor(position);
  const high = Math.ceil(position);
  const lower = sorted[low] as Decimal;
  const upper = sorted[high] as Decimal;
  return lower.plus(upper.minus(lower).times(position - low));
}

const text = (value: Decimal) => toDecimalString(value.toDecimalPlaces(MOVE_PLACES));

/** Median and quartiles of the values, as decimal text. Equal in any order of the input. */
export function spreadOf(values: readonly Decimal[]): Spread {
  if (values.length === 0) return { n: 0, median: null, q1: null, q3: null };
  const sorted = [...values].sort((a, b) => a.comparedTo(b));
  return {
    n: sorted.length,
    median: text(quantile(sorted, MEDIAN)),
    q1: text(quantile(sorted, QUARTILE)),
    q3: text(quantile(sorted, QUARTILE * 3)),
  };
}
