import Decimal from "decimal.js";

/** Exact enough for the products of token amounts and prices, as the app's own money type is. */
export const Dec = Decimal.clone({ precision: 60 });
export const BPS = 10_000;
