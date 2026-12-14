import Decimal from "decimal.js";

/** Exact enough for the products of token amounts and prices, as the app's own money type is. */
export const Dec = Decimal.clone({ precision: 60 });
export const BPS = 10_000;

const SMALL_USD_DIGITS = 4;
const USD_PLACES = 2;
const BPS_PLACES = 1;
const PERCENT = 100;

/** The page's dollar text, redone: two decimals from $1 up, four significant digits below, two decimals at least. */
export function usdText(value: InstanceType<typeof Dec>): string {
  const rounded = value.abs().gte(1) ? value : value.toSignificantDigits(SMALL_USD_DIGITS, Dec.ROUND_HALF_UP);
  const places = rounded.abs().gte(1) ? USD_PLACES : Math.max(rounded.decimalPlaces(), USD_PLACES);
  return `$${rounded.toFixed(places, Dec.ROUND_HALF_UP)}`;
}

/** The page's cost rate text, redone from basis points as `formatRate` writes it: "0.80% (80 bps)", "1.60% (159.5 bps)". */
export function rateText(bps: InstanceType<typeof Dec>): string {
  const basis = bps.toFixed(BPS_PLACES, Dec.ROUND_HALF_UP).replace(/[.]0$/, "");
  return `${bps.div(BPS / PERCENT).toFixed(2, Dec.ROUND_HALF_UP)}% (${basis} bps)`;
}
