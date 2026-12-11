import type Decimal from "decimal.js";
import { BPS_SCALE, Money, parseDecimal } from "./money";
import { HOURS_PER_DAY, SECONDS_PER_HOUR, SECONDS_PER_MINUTE } from "./time";

/**
 * Every figure the pages print goes through this module, so one kind of number has one format. Display only: the
 * API keeps the exact decimal strings, and the math never reads a rounded text.
 */

const NOT_AVAILABLE = "n/a";
const USD_PLACES = 2;
const SMALL_USD_SIGNIFICANT_DIGITS = 4;
const TOKEN_SIGNIFICANT_DIGITS = 6;
const EXACT_SIGNIFICANT_DIGITS = 12;
const RATE_PERCENT_PLACES = 2;
const BPS_SIGNIFICANT_DIGITS = 3;
const SHARE_SIGNIFICANT_DIGITS = 3;
const PERCENT_SCALE = 100;
const COMPACT_PLACES = 2;
const COMPACT_STEPS = [
  { from: "1e9", suffix: "B" },
  { from: "1e6", suffix: "M" },
  { from: "1e3", suffix: "K" },
] as const;

function toDecimal(value: string | Decimal): Decimal {
  return typeof value === "string" ? parseDecimal(value) : value;
}

function groupThousands(integer: string): string {
  return integer.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** Plain notation with `places` decimals and thousands separators; a rounded zero has no minus sign. */
function fixedGrouped(value: Decimal, places: number): { sign: string; text: string } {
  const fixed = value.toFixed(places, Money.ROUND_HALF_UP);
  const unsigned = fixed.startsWith("-") ? fixed.slice(1) : fixed;
  const [integer = "0", fraction] = unsigned.split(".");
  const isZero = /^[0.]*$/.test(unsigned);
  return {
    sign: fixed.startsWith("-") && !isZero ? "-" : "",
    text: `${groupThousands(integer)}${fraction === undefined ? "" : `.${fraction}`}`,
  };
}

/**
 * Plain notation with `significantDigits` significant digits and no trailing zeros. The integer part is never cut:
 * 123456789 stays 123456789.
 */
function significant(
  value: Decimal,
  significantDigits: number,
  rounding: Decimal.Rounding = Money.ROUND_HALF_UP,
): string {
  if (value.isZero()) return "0";
  const places = Math.max(significantDigits - 1 - value.e, 0);
  const fixed = value.toFixed(places, rounding);
  return places === 0 ? fixed : fixed.replace(/0+$/, "").replace(/\.$/, "");
}

/**
 * Dollars: two decimals from $1 up ($8,978.61), four significant digits below it ($0.1767, $0.00001859) so a
 * long-tail price or a small cost is never shown as $0.00. Below a dollar a figure keeps at least two decimals.
 */
export function formatUsd(value: string | Decimal): string {
  const decimal = toDecimal(value);
  const rounded = decimal.abs().lt(1)
    ? decimal.toSignificantDigits(SMALL_USD_SIGNIFICANT_DIGITS, Money.ROUND_HALF_UP)
    : decimal;
  if (rounded.abs().gte(1) || rounded.isZero()) {
    const { sign, text } = fixedGrouped(rounded, USD_PLACES);
    return `${sign}$${text}`;
  }
  const places = Math.max(SMALL_USD_SIGNIFICANT_DIGITS - 1 - rounded.e, USD_PLACES);
  const { sign, text } = fixedGrouped(rounded, places);
  return `${sign}$${text.replace(/(\.\d{2}\d*?)0+$/, "$1")}`;
}

/** A token's USD price, or "n/a" when the provider sent none. */
export function formatTokenPrice(value: string | null): string {
  return value === null ? NOT_AVAILABLE : formatUsd(value);
}

/** Whole dollars, for a pool's liquidity and a trade size: figures that are large and approximate. */
export function formatUsdWhole(value: string | Decimal): string {
  const { sign, text } = fixedGrouped(toDecimal(value), 0);
  return `${sign}$${text}`;
}

/** Liquidity and volume: $1.23M. */
export function formatUsdCompact(value: string | null): string {
  if (value === null) return NOT_AVAILABLE;
  const amount = parseDecimal(value);
  for (const { from, suffix } of COMPACT_STEPS) {
    if (amount.abs().gte(from)) {
      const { sign, text } = fixedGrouped(amount.div(from), COMPACT_PLACES);
      return `${sign}$${text}${suffix}`;
    }
  }
  return formatUsd(amount);
}

/**
 * A cost rate given in basis points: percent first, bps in brackets, "0.80% (80 bps)". The bps keep three
 * significant digits, so 4.4 bps stays 4.4 and 151.05 bps reads 151.
 */
export function formatRate(bps: string | Decimal): string {
  const decimal = toDecimal(bps);
  const percent = decimal.div(BPS_SCALE / PERCENT_SCALE).toFixed(RATE_PERCENT_PLACES, Money.ROUND_HALF_UP);
  return `${percent === "-0.00" ? "0.00" : percent}% (${significant(decimal, BPS_SIGNIFICANT_DIGITS)} bps)`;
}

/** A share (0.02 is 2%) as a percent, rounded down: a share just under a threshold must not read as equal to it. */
export function formatPercent(share: string | Decimal): string {
  const percent = toDecimal(share).times(PERCENT_SCALE);
  return `${significant(percent, SHARE_SIGNIFICANT_DIGITS, Money.ROUND_DOWN)}%`;
}

/** A token amount or a price ratio: six significant digits and thousands separators, the symbol after. */
export function formatTokenAmount(value: string | Decimal, symbol?: string): string {
  const rounded = toDecimal(value).toSignificantDigits(TOKEN_SIGNIFICANT_DIGITS, Money.ROUND_HALF_UP);
  const { sign, text } = fixedGrouped(rounded, rounded.decimalPlaces());
  return symbol === undefined ? `${sign}${text}` : `${sign}${text} ${symbol}`;
}

/** The unrounded figure of a row for a reader who redoes the sum: twelve significant digits, never an exponent. */
export function formatExact(value: string): string {
  try {
    return significant(parseDecimal(value), EXACT_SIGNIFICANT_DIGITS);
  } catch {
    return value;
  }
}

/** How long ago, in the largest unit that is at least one: "12 s ago", "2 min ago", "3 h ago", "2 d ago". */
export function formatRelativeTime(seconds: number): string {
  const elapsed = Math.max(0, Math.floor(seconds));
  if (elapsed < SECONDS_PER_MINUTE) return `${elapsed} s ago`;
  if (elapsed < SECONDS_PER_HOUR) return `${Math.floor(elapsed / SECONDS_PER_MINUTE)} min ago`;
  if (elapsed < SECONDS_PER_HOUR * HOURS_PER_DAY) return `${Math.floor(elapsed / SECONDS_PER_HOUR)} h ago`;
  return `${Math.floor(elapsed / (SECONDS_PER_HOUR * HOURS_PER_DAY))} d ago`;
}
