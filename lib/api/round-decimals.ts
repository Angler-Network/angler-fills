import { EXACT_SIGNIFICANT_DIGITS, formatExact } from "@/lib/shared/format";

/** A decimal with a fraction: "-12.5", "0.000123". An integer (base units, lamports), an address or a signature never matches. */
const FRACTION = /^-?\d+\.\d+$/;

function significantDigits(decimal: string): number {
  return decimal.replace(/^-?[0.]*/, "").replace(".", "").length;
}

function roundDecimal(_key: string, value: unknown): unknown {
  if (typeof value !== "string" || !FRACTION.test(value)) return value;
  return significantDigits(value) > EXACT_SIGNIFICANT_DIGITS ? formatExact(value) : value;
}

/**
 * An answer as it is sent, with each decimal string cut to the twelve significant digits of `formatExact`: the engine
 * keeps up to 60, and a reader has no use for forty of them. The integer part is never cut. Runs on the answer only,
 * after the math.
 */
export function roundDecimals<T>(answer: T): T {
  return JSON.parse(JSON.stringify(answer, roundDecimal)) as T;
}
