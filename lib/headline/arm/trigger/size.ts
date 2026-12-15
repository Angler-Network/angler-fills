import { toBaseUnits } from "@/lib/shared/base-units";
import { parseDecimal, toDecimalString } from "@/lib/shared/money";

/**
 * What a USDC is counted at when Coingecko gives no price for it: one US dollar. The guard says so when it uses it, and
 * the size of the swap is then within the stablecoin's own distance from par.
 */
export const USD_PAR = "1";

/**
 * The paying token's base units that are worth the rule's USD size at the token's Coingecko USD price, rounded down so
 * the trade is never larger than the size. Null when the price is not above zero or the amount rounds to zero.
 */
export function sizeToBaseUnits(sizeUsd: string, priceUsd: string | null, decimals: number): string | null {
  if (priceUsd === null) return null;
  const price = parseDecimal(priceUsd);
  if (!price.gt(0)) return null;
  return toBaseUnits(toDecimalString(parseDecimal(sizeUsd).div(price)), decimals);
}
