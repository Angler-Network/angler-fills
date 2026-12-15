import { positiveDecimalText, positiveInt } from "@/lib/config/env-parsers";
import type { PoolRule } from "./pools/main-pool";
import type { OhlcvTimeframe } from "@/lib/coingecko/endpoints/ohlcv";

export const spotEnvShape = {
  CANDLE_STALE_MINUTES_1M: positiveInt,
  CANDLE_STALE_MINUTES_1H: positiveInt,
  CANDLE_STALE_MINUTES_1D: positiveInt,
  POOL_MAX_LIQUIDITY_TO_VOLUME: positiveDecimalText,
  POOL_ACTIVE_TRADE_SHARE: positiveDecimalText,
};

export type SpotSettings = {
  /** The chart is marked stale when its newest candle is older than this many minutes at the time of the read, by timeframe. */
  staleCandleMinutes: Record<OhlcvTimeframe, number>;
  /** A pool that lists more liquidity than this many times its 24 hour volume is "Liquidity not credible" and never the main pool. A decimal text. */
  maxLiquidityToVolume: string;
  /** A pool is active when its 24 hour trades are at least this share of the busiest pool's; the main pool is the deepest active one. */
  activeTradeShare: string;
};

/** The rule that ranks a token's pools. `quoteAssets` when the token is itself one (USDC, SOL): see `PoolRule`. */
export function poolRuleOf(spot: SpotSettings, quoteAssets?: readonly string[]): PoolRule {
  const rule = { maxLiquidityToVolume: spot.maxLiquidityToVolume, activeTradeShare: spot.activeTradeShare };
  return quoteAssets === undefined ? rule : { ...rule, quoteAssets };
}

export function spotSettings(e: {
  CANDLE_STALE_MINUTES_1M: number;
  CANDLE_STALE_MINUTES_1H: number;
  CANDLE_STALE_MINUTES_1D: number;
  POOL_MAX_LIQUIDITY_TO_VOLUME: string;
  POOL_ACTIVE_TRADE_SHARE: string;
}): SpotSettings {
  return {
    staleCandleMinutes: {
      minute: e.CANDLE_STALE_MINUTES_1M,
      hour: e.CANDLE_STALE_MINUTES_1H,
      day: e.CANDLE_STALE_MINUTES_1D,
    },
    maxLiquidityToVolume: e.POOL_MAX_LIQUIDITY_TO_VOLUME,
    activeTradeShare: e.POOL_ACTIVE_TRADE_SHARE,
  };
}
