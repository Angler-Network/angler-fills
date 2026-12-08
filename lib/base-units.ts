import { Money, parseDecimal } from "./money";

/** A typed decimal amount to integer base units, rounded down so the swap never asks for more than was typed. Null for text that is not a positive amount. */
export function toBaseUnits(text: string, decimals: number): string | null {
  let amount;
  try {
    amount = parseDecimal(text);
  } catch {
    return null;
  }
  const units = amount.mul(new Money(10).pow(decimals)).floor();
  return units.gt(0) ? units.toFixed(0) : null;
}

/** Integer base units to a plain decimal string, cut (not rounded) to `maxFractionDigits`. */
export function fromBaseUnits(units: string, decimals: number, maxFractionDigits = decimals): string {
  return new Money(units)
    .div(new Money(10).pow(decimals))
    .toDecimalPlaces(maxFractionDigits, Money.ROUND_DOWN)
    .toFixed();
}

/** Jupiter reports price impact as a fraction (0.01 is 1%). Returns percent text with `fractionDigits` places. */
export function fractionToPercent(fraction: string, fractionDigits = 3): string {
  return new Money(fraction).mul(100).toDecimalPlaces(fractionDigits, Money.ROUND_HALF_UP).toFixed();
}

export const U64_MAX = 2n ** 64n - 1n;

/** True for integer base-unit text that fits in the u64 an SPL token amount is stored in. */
export function fitsU64(units: string): boolean {
  return /^\d+$/.test(units) && BigInt(units) <= U64_MAX;
}
