import type Decimal from "decimal.js";
import { toDecimalString } from "@/lib/money";
import { shareDoneAt } from "./share";
import type { GaugeParams, SampleItem } from "./types";

const TWO = 2;

/** The median, and the mean of the two middle values with an even count. Null with none. */
export function median(values: readonly Decimal[]): Decimal | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a.comparedTo(b));
  const middle = Math.floor(sorted.length / TWO);
  const upper = sorted[middle] as Decimal;
  return sorted.length % TWO === 1 ? upper : (sorted[middle - 1] as Decimal).plus(upper).div(TWO);
}

export type GaugeSummary = {
  /** Past items that have a price at this age: the sample the median comes from. */
  size: number;
  /** The symbols those items are about, each once, in the order of first appearance. */
  tokens: string[];
  /** Median share of the move done at this age, a decimal string from 0 to 1. Null below `minSample`. */
  medianShare: string | null;
};

/**
 * Median share done at `ageSeconds` over the items that have a candle at that age. Below `minSample` the median is
 * withheld: a few items say nothing about the next one.
 */
export function summarize(
  items: readonly SampleItem[],
  ageSeconds: number,
  params: Pick<GaugeParams, "horizonMinutes" | "maxGapMinutes" | "minSample">,
): GaugeSummary {
  const priced = items.flatMap((item) => {
    const share = shareDoneAt(item, ageSeconds, params);
    return share === null ? [] : [{ symbol: item.symbol, share }];
  });
  const shares = priced.map((entry) => entry.share);
  const middle = shares.length < params.minSample ? null : median(shares);
  return {
    size: shares.length,
    tokens: [...new Set(priced.map((entry) => entry.symbol))],
    medianShare: middle === null ? null : toDecimalString(middle),
  };
}
