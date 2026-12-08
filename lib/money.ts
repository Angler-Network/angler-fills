import Decimal from "decimal.js";

/**
 * Own constructor, so the global Decimal settings stay untouched. 60 significant digits keep the
 * products of token amounts and prices, and the sums of report rows, exact.
 */
export const Money = Decimal.clone({ precision: 60, rounding: Decimal.ROUND_HALF_UP });

export const BPS_SCALE = 10_000;
export const USD_DISPLAY_PLACES = 2;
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

export function formatUsd(value: string | Decimal, places = USD_DISPLAY_PLACES): string {
  const decimal = typeof value === "string" ? parseDecimal(value) : value;
  const fixed = decimal.toFixed(places, Money.ROUND_HALF_UP);
  const unsigned = fixed.startsWith("-") ? fixed.slice(1) : fixed;
  const [integer = "0", fraction] = unsigned.split(".");
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const isZero = /^[0.]*$/.test(unsigned);
  const sign = fixed.startsWith("-") && !isZero ? "-" : "";
  return `${sign}$${grouped}${fraction === undefined ? "" : `.${fraction}`}`;
}

export function formatBps(value: string | Decimal, places = BPS_DISPLAY_PLACES): string {
  const decimal = typeof value === "string" ? parseDecimal(value) : value;
  return `${decimal.toFixed(places, Money.ROUND_HALF_UP)} bps`;
}
