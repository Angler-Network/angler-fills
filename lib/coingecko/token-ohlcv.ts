import "server-only";
import { type AppConfig, getConfig } from "@/lib/config";
import { coingeckoGet } from "./client";
import { type Ohlcv, type OhlcvTimeframe, ohlcvSchema } from "./ohlcv";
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
  return {
    path: `/onchain/networks/${network}/tokens/${args.tokenAddress}/ohlcv/${args.timeframe}`,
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
