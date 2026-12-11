import Decimal from "decimal.js";

/** Exact enough for the products of token amounts and prices, as the app's own money type is. */
export const Dec = Decimal.clone({ precision: 60 });
export const BPS = 10_000;

const SMALL_USD_DIGITS = 4;
const USD_PLACES = 2;
const BPS_DIGITS = 3;
const PERCENT = 100;

/** The page's dollar text, redone: two decimals from $1 up, four significant digits below, two decimals at least. */
export function usdText(value: InstanceType<typeof Dec>): string {
  const rounded = value.abs().gte(1) ? value : value.toSignificantDigits(SMALL_USD_DIGITS, Dec.ROUND_HALF_UP);
  const places = rounded.abs().gte(1) ? USD_PLACES : Math.max(rounded.decimalPlaces(), USD_PLACES);
  return `$${rounded.toFixed(places, Dec.ROUND_HALF_UP)}`;
}

/** The page's cost rate text, redone from basis points: "0.80% (80 bps)". */
export function rateText(bps: InstanceType<typeof Dec>): string {
  const places = Math.max(BPS_DIGITS - 1 - bps.e, 0);
  return `${bps.div(BPS / PERCENT).toFixed(2, Dec.ROUND_HALF_UP)}% (${new Dec(bps.toFixed(places, Dec.ROUND_HALF_UP)).toFixed()} bps)`;
}
