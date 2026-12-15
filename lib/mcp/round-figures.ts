import { Money, parseDecimal, toDecimalString } from "@/lib/shared/money";

const BPS_PLACES = 4;
const USD_PLACES = 6;

function rounded(text: string, places: number): string {
  return toDecimalString(parseDecimal(text).toDecimalPlaces(places, Money.ROUND_HALF_UP));
}

/**
 * The tool outputs round their figures for a reader: the engine keeps up to 60 significant digits, and an agent has no
 * use for forty of them. A field named `*_bps` keeps 4 decimals and one named `*_usd` keeps 6, rounded half up; every
 * other field keeps the twelve significant digits of an API answer (`roundDecimals`).
 */
export function roundFigures<T>(value: T): T {
  if (Array.isArray(value)) return value.map(roundFigures) as T;
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, field]) => {
      if (typeof field === "string" && key.endsWith("_bps")) return [key, rounded(field, BPS_PLACES)];
      if (typeof field === "string" && key.endsWith("_usd")) return [key, rounded(field, USD_PLACES)];
      return [key, roundFigures(field)];
    }),
  ) as T;
}
