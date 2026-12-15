import { OHLCV_MAX_LIMIT } from "@/lib/coingecko/endpoints/ohlcv";
import { poolOhlcvRequest } from "@/lib/coingecko/endpoints/pool-ohlcv";
import type { CoingeckoRequest } from "@/lib/coingecko/request";
import type { TokenSide } from "@/lib/spot/api";

// The route reads these requests in demo mode and the fixture recorder writes them, through `readBacktest`.
// The request decides the fixture file name, so there is one builder.

export type CandlePageArgs = {
  poolAddress: string;
  /** The side of the pool whose USD price the candles show. */
  side: TokenSide;
  /** Unix seconds: the page holds the candles before this time. */
  before: number;
  /** Default: the most the endpoint gives. */
  limit?: number;
};

/** One page of minute candles, newest first as Coingecko sends them. */
export function candlePageRequest(network: string, args: CandlePageArgs): CoingeckoRequest {
  return poolOhlcvRequest(network, {
    poolAddress: args.poolAddress,
    timeframe: "minute",
    token: args.side,
    beforeTimestamp: args.before,
    limit: args.limit ?? OHLCV_MAX_LIMIT,
  });
}
