import Decimal from "decimal.js";

/**
 * Own constructor, so the global Decimal settings stay untouched. 60 significant digits keep the
 * products of token amounts and prices, and the sums of report rows, exact.
 */
export const Money = Decimal.clone({ precision: 60, rounding: Decimal.ROUND_HALF_UP });

export const BPS_SCALE = 10_000;
const USD_DISPLAY_PLACES = 2;
/** Swap costs are small: two places would show most of them as $0.00. Every USD cost figure uses these places. */
export const USD_PLACES = 4;
/** Pool liquidity is large and approximate: whole dollars. */
export const LIQUIDITY_USD_PLACES = 0;
export const BPS_DISPLAY_PLACES = 1;

// Plain decimal notation with a short exponent. Rejects hex, "NaN" and "Infinity", which Decimal accepts.
const DECIMAL_PATTERN = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d{1,3})?$/;

export function parseDecimal(value: string): Decimal {
  const text = value.trim();
  if (!DECIMAL_PATTERN.test(text)) {
    throw new Error(`Not a decimal string: "${value}"`);
  }
  return new Money(text);
}

export function parsePositiveDecimal(value: string): Decimal {
  const parsed = parseDecimal(value);
  if (!parsed.gt(0)) {
    throw new Error(`Expected a positive decimal, got "${value}"`);
  }
  return parsed;
}

/** Plain notation, never an exponent, so a string can be shown and parsed back without loss. */
export function toDecimalString(value: Decimal): string {
  return value.toFixed();
}

export function ratioToBps(numerator: Decimal, denominator: Decimal): Decimal {
  return numerator.div(denominator).times(BPS_SCALE);
}

function toDecimal(value: string | Decimal): Decimal {
  return typeof value === "string" ? parseDecimal(value) : value;
}

export function formatUsd(value: string | Decimal, places = USD_DISPLAY_PLACES): string {
  const decimal = toDecimal(value);
  const fixed = decimal.toFixed(places, Money.ROUND_HALF_UP);
  const unsigned = fixed.startsWith("-") ? fixed.slice(1) : fixed;
  const [integer = "0", fraction] = unsigned.split(".");
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const isZero = /^[0.]*$/.test(unsigned);
  const sign = fixed.startsWith("-") && !isZero ? "-" : "";
  return `${sign}$${grouped}${fraction === undefined ? "" : `.${fraction}`}`;
}

export function formatBps(value: string | Decimal, places = BPS_DISPLAY_PLACES): string {
  const decimal = toDecimal(value);
  return `${decimal.toFixed(places, Money.ROUND_HALF_UP)} bps`;
}

const SIGNIFICANT_DISPLAY_DIGITS = 6;

/**
 * Plain notation with `significantDigits` significant digits and no trailing zeros. The integer part is never cut:
 * 123456789 stays 123456789. For amounts and prices that span many magnitudes; the exact string belongs in a tooltip.
 */
export function formatDecimal(
  value: string | Decimal,
  significantDigits = SIGNIFICANT_DISPLAY_DIGITS,
  rounding: Decimal.Rounding = Money.ROUND_HALF_UP,
): string {
  const decimal = toDecimal(value);
  if (decimal.isZero()) return "0";
  const places = Math.max(significantDigits - 1 - decimal.e, 0);
  const fixed = decimal.toFixed(places, rounding);
  return places === 0 ? fixed : fixed.replace(/0+$/, "").replace(/\.$/, "");
}

const PERCENT_SCALE = 100;
const PERCENT_SIGNIFICANT_DIGITS = 3;

/** A share (0.02 is 2%) as a percent, rounded down: a share just under a threshold must not read as equal to it. */
export function formatPercent(share: string | Decimal): string {
  const decimal = toDecimal(share);
  return `${formatDecimal(decimal.times(PERCENT_SCALE), PERCENT_SIGNIFICANT_DIGITS, Money.ROUND_DOWN)}%`;
}

/** A USD price per token, which can be far below one cent, so it keeps significant digits instead of cents. */
export function formatUsdPrice(value: string | Decimal, significantDigits = SIGNIFICANT_DISPLAY_DIGITS): string {
  const decimal = toDecimal(value);
  const text = formatDecimal(decimal.abs(), significantDigits);
  return `${decimal.isNegative() && text !== "0" ? "-" : ""}$${text}`;
}
