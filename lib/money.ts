import Decimal from "decimal.js";

/**
 * Own constructor, so the global Decimal settings stay untouched. 60 significant digits keep the
 * products of token amounts and prices, and the sums of report rows, exact.
 */
export const Money = Decimal.clone({ precision: 60, rounding: Decimal.ROUND_HALF_UP });

export const BPS_SCALE = 10_000;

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
