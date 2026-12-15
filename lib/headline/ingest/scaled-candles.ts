import type { MinuteCandle } from "@/lib/shared/market/candle";
import "server-only";
import type { AppConfig } from "@/lib/config/config";
import { candlesInUiUnits } from "@/lib/report/ingest/scaled-ui-swaps";
import { multiplierAt } from "@/lib/solana/scaled-ui";
import { decidePriceUnit, type PoolPricing, type PriceScaledUi } from "@/lib/solana/scaled-unit";
import { tokenSide } from "@/lib/spot/pools";

type PoolPrices = Parameters<typeof tokenSide>[0] & {
  baseTokenPriceUsd: string | null;
  quoteTokenPriceUsd: string | null;
};

/**
 * The pool's candles in the wallet's units when the token is a scaled UI amount token whose pool price is per raw token.
 * A uniform divisor leaves every return and cost of the backtest as it is. When the multiplier changes inside the span
 * the candles are left as they are: converting them would put a step into the series that no trade could have earned.
 */
export function backtestCandles(
  pool: PoolPrices,
  mint: string,
  candles: readonly MinuteCandle[],
  pricing: PoolPricing | null,
  config: AppConfig,
  nowSeconds: number,
): { candles: readonly MinuteCandle[]; scaledUi: PriceScaledUi | null } {
  if (pricing === null) return { candles, scaledUi: null };
  const price = tokenSide(pool, mint) === "quote" ? pool.quoteTokenPriceUsd : pool.baseTokenPriceUsd;
  const decided = decidePriceUnit(mint, price, pricing, config.scaledUi.unitTolerancePercent, nowSeconds);
  if (decided === null) return { candles, scaledUi: null };
  if (decided.scaledUi.unit !== "converted") return { candles, scaledUi: decided.scaledUi };
  const first = candles[0];
  const last = candles.at(-1);
  const uniform =
    first === undefined ||
    last === undefined ||
    multiplierAt(pricing.scaledUi, first.timestamp) === multiplierAt(pricing.scaledUi, last.timestamp);
  return uniform
    ? { candles: candlesInUiUnits(candles, pricing.scaledUi), scaledUi: decided.scaledUi }
    : { candles, scaledUi: { ...decided.scaledUi, unit: "changes_in_span" } };
}
