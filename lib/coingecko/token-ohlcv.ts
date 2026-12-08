import "server-only";
import { type AppConfig, getConfig } from "@/lib/config";
import { coingeckoGet } from "./client";
import { type Ohlcv, type OhlcvTimeframe, ohlcvSchema } from "./ohlcv";
import { addressSegment, networkSegment } from "./path";
import type { CoingeckoRequest } from "./request";

export type TokenOhlcvArgs = {
  tokenAddress: string;
  timeframe: OhlcvTimeframe;
  aggregate?: number;
  beforeTimestamp?: number;
  limit?: number;
};

/** Candles of the token's most liquid pool, in USD. The report prices SOL (the network fee) with this. */
export function tokenOhlcvRequest(network: string, args: TokenOhlcvArgs): CoingeckoRequest {
  const token = addressSegment(args.tokenAddress, "/onchain/networks/{network}/tokens/{token}/ohlcv/{timeframe}");
  return {
    path: `/onchain/networks/${networkSegment(network)}/tokens/${token}/ohlcv/${args.timeframe}`,
    query: {
      aggregate: args.aggregate ?? 1,
      currency: "usd",
      before_timestamp: args.beforeTimestamp,
      limit: args.limit,
    },
  };
}

export { ohlcvSchema as tokenOhlcvSchema };

export function getTokenOhlcv(args: TokenOhlcvArgs, config: AppConfig = getConfig()): Promise<Ohlcv> {
  return coingeckoGet(tokenOhlcvRequest(config.coingecko.network, args), ohlcvSchema, config);
}
