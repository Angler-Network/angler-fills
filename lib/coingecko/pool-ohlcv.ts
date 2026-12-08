import "server-only";
import { type AppConfig, getConfig } from "@/lib/config";
import { coingeckoGet } from "./client";
import { type Ohlcv, type OhlcvTimeframe, ohlcvSchema } from "./ohlcv";
import type { CoingeckoRequest } from "./request";

export type PoolOhlcvArgs = {
  poolAddress: string;
  timeframe: OhlcvTimeframe;
  /** Candle width in timeframe units. Default 1. */
  aggregate?: number;
  beforeTimestamp?: number;
  limit?: number;
  /** "base", "quote" or a token address: the token whose USD price the candles show. Default "base". */
  token?: string;
};

/** Defaults are always sent, so `{}` and `{ aggregate: 1, token: "base" }` use the same fixture. */
export function poolOhlcvRequest(network: string, args: PoolOhlcvArgs): CoingeckoRequest {
  return {
    path: `/onchain/networks/${network}/pools/${args.poolAddress}/ohlcv/${args.timeframe}`,
    query: {
      aggregate: args.aggregate ?? 1,
      currency: "usd",
      token: args.token ?? "base",
      before_timestamp: args.beforeTimestamp,
      limit: args.limit,
    },
  };
}

export { ohlcvSchema as poolOhlcvSchema };

export function getPoolOhlcv(args: PoolOhlcvArgs, config: AppConfig = getConfig()): Promise<Ohlcv> {
  return coingeckoGet(poolOhlcvRequest(config.coingecko.network, args), ohlcvSchema, config);
}
