import "server-only";
import { type AppConfig, getConfig } from "@/lib/config/config";
import { coingeckoGet } from "../client";
import { type Ohlcv, type OhlcvTimeframe, ohlcvSchema } from "./ohlcv";
import { addressSegment, networkSegment } from "../path";
import type { CoingeckoRequest } from "../request";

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
  const pool = addressSegment(args.poolAddress, "/onchain/networks/{network}/pools/{pool}/ohlcv/{timeframe}");
  return {
    path: `/onchain/networks/${networkSegment(network)}/pools/${pool}/ohlcv/${args.timeframe}`,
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
