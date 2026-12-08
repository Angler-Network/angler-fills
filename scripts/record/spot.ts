import { ohlcvSchema } from "@/lib/coingecko/ohlcv";
import type { Pool, PoolToken } from "@/lib/coingecko/pool";
import { poolOhlcvRequest } from "@/lib/coingecko/pool-ohlcv";
import { searchPoolsRequest, searchPoolsSchema } from "@/lib/coingecko/search-pools";
import { tokenPoolsRequest, tokenPoolsSchema } from "@/lib/coingecko/token-pools";
import { tokenPriceRequests, tokenPriceSchema } from "@/lib/coingecko/token-price";
import type { AppConfig } from "@/lib/config";
import { SPOT_CANDLE_TIMEFRAMES, SPOT_POOLS_PER_TOKEN, SPOT_TOKEN_COUNT } from "./criteria";
import type { Recorder } from "./recorder";

/** The base tokens of the top pools, first come first kept. */
export function pickSpotTokens(pools: Pool[]): PoolToken[] {
  const tokens = new Map<string, PoolToken>();
  for (const pool of pools) {
    if (tokens.size < SPOT_TOKEN_COUNT && !tokens.has(pool.baseToken.address))
      tokens.set(pool.baseToken.address, pool.baseToken);
  }
  return [...tokens.values()];
}

/** What the spot screen reads: search by token symbol, each token's pools, hour and day candles of the top pools, prices. */
export async function recordSpotScreen(recorder: Recorder, config: AppConfig, tokens: PoolToken[]): Promise<void> {
  const network = config.coingecko.network;
  for (const symbol of new Set(tokens.map((token) => token.symbol))) {
    await recorder.record(searchPoolsRequest(network, { query: symbol }), searchPoolsSchema);
  }
  for (const token of tokens) {
    const pools = await recorder.record(tokenPoolsRequest(network, { tokenAddress: token.address }), tokenPoolsSchema);
    for (const pool of pools.slice(0, SPOT_POOLS_PER_TOKEN)) {
      for (const timeframe of SPOT_CANDLE_TIMEFRAMES) {
        await recorder.record(poolOhlcvRequest(network, { poolAddress: pool.address, timeframe }), ohlcvSchema);
      }
    }
  }
  const addresses = [...tokens.map((token) => token.address), config.solMint];
  for (const request of tokenPriceRequests(network, addresses)) await recorder.record(request, tokenPriceSchema);
}
