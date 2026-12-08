import type { Candle } from "@/lib/coingecko/ohlcv";
import { multiplierAt, toUiPrice } from "@/lib/solana/scaled-ui";
import { decidePriceUnit, type PoolPricing, type PriceScaledUi } from "@/lib/solana/scaled-unit";
import type { PoolView } from "./api";
import { tokenSide } from "./pools";

type PoolWithUnit = PoolView & { scaledUi?: PriceScaledUi };

/**
 * The pools of a scaled token (`pricing` null: not one, or its mint could not be read, which shows nothing) with the price of that token in the wallet's units where the unit of the pool could be
 * decided, and the pool saying what was done. Liquidity and volume are USD and stay as they are.
 */
export function withScaledUnits(
  pools: readonly PoolView[],
  mint: string,
  pricing: PoolPricing | null,
  tolerancePercent: number,
  nowSeconds: number,
): PoolWithUnit[] {
  if (pricing === null) return [...pools];
  return pools.map((pool) => {
    if (pool.baseToken.address !== mint && pool.quoteToken.address !== mint) return pool;
    const key = tokenSide(pool, mint) === "quote" ? "quoteTokenPriceUsd" : "baseTokenPriceUsd";
    const decided = decidePriceUnit(mint, pool[key], pricing, tolerancePercent, nowSeconds);
    return decided === null ? pool : { ...pool, [key]: decided.price, scaledUi: decided.scaledUi };
  });
}

/** The candles of a pool whose prices were converted, in the wallet's units: each candle by the multiplier of its own minute. Volume is USD. */
export function candlesInWalletUnits(candles: readonly Candle[], scaledUi: PriceScaledUi | undefined): Candle[] {
  if (scaledUi?.unit !== "converted") return [...candles];
  const { config } = scaledUi;
  return candles.map((candle) => {
    const multiplier = multiplierAt(config, candle.time);
    return {
      ...candle,
      open: toUiPrice(candle.open, multiplier),
      high: toUiPrice(candle.high, multiplier),
      low: toUiPrice(candle.low, multiplier),
      close: toUiPrice(candle.close, multiplier),
    };
  });
}
