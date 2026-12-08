import { formatUsd, Money, parseDecimal } from "@/lib/money";

const NOT_AVAILABLE = "n/a";
const COMPACT_STEPS = [
  { from: "1e9", suffix: "B" },
  { from: "1e6", suffix: "M" },
  { from: "1e3", suffix: "K" },
] as const;
const COMPACT_PLACES = 2;
const PRICE_SIGNIFICANT_DIGITS = 4;

/** Liquidity and volume: $1.23M. */
export function formatUsdCompact(value: string | null): string {
  if (value === null) return NOT_AVAILABLE;
  const amount = parseDecimal(value);
  for (const { from, suffix } of COMPACT_STEPS) {
    if (amount.abs().gte(from)) return `${formatUsd(amount.div(from), COMPACT_PLACES)}${suffix}`;
  }
  return formatUsd(amount);
}

/** A token price: cents from $1 up, 4 significant digits below it, so a long-tail price is not shown as $0.00. */
export function formatTokenPrice(value: string | null): string {
  if (value === null) return NOT_AVAILABLE;
  const price = parseDecimal(value);
  if (price.gte(1) || price.isZero()) return formatUsd(price);
  return `$${new Money(price).toSignificantDigits(PRICE_SIGNIFICANT_DIGITS).toFixed()}`;
}
