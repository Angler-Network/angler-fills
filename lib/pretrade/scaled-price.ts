import { Money } from "@/lib/shared/money";
import { multiplierAt } from "@/lib/solana/scaled-ui/scaled-ui";
import { decidePriceUnit, type PoolPricing, type PriceScaledUi } from "@/lib/solana/scaled-ui/scaled-unit";

type CostPrice = { priceUsd: string | null; scaledUi?: PriceScaledUi };

/**
 * The price the cost of a trade multiplies the quote's raw amount by: USD per raw token. Coingecko's token price is per
 * raw token for some scaled tokens and per wallet token for others; a wallet price is multiplied by the multiplier. When
 * the two units are within the tolerance of each other (a multiplier near 1) Coingecko's price is used as it is, and the
 * card says the cost can be off by up to the gap between them: a cost with a stated bound is better than none. A price
 * near neither unit, or with no quote to compare with, gives no price: the cost would be wrong by the multiplier.
 */
export function priceForCost(
  mint: string,
  price: string | null,
  pricing: PoolPricing | null,
  tolerancePercent: number,
  nowSeconds: number,
): CostPrice {
  if (price === null) return { priceUsd: null };
  if (pricing === null) return { priceUsd: price };
  const decided = decidePriceUnit(mint, price, pricing, tolerancePercent, nowSeconds);
  if (decided === null) return { priceUsd: price };
  const { scaledUi } = decided;
  switch (scaledUi.unit) {
    case "converted":
    case "ambiguous":
      return { priceUsd: price, scaledUi };
    case "already_wallet":
      return { priceUsd: new Money(price).mul(multiplierAt(pricing.scaledUi, nowSeconds)).toFixed(), scaledUi };
    default:
      return { priceUsd: null, scaledUi };
  }
}
