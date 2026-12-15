import { OHLCV_TIMEFRAMES, ohlcvSchema } from "@/lib/coingecko/endpoints/ohlcv";
import { poolRuleOf } from "@/lib/spot/env";
import type { Pool, PoolToken } from "@/lib/coingecko/endpoints/pool";
import { poolOhlcvRequest } from "@/lib/coingecko/endpoints/pool-ohlcv";
import { searchPoolsRequest, searchPoolsSchema } from "@/lib/coingecko/endpoints/search-pools";
import { tokenPoolsRequest, tokenPoolsSchema } from "@/lib/coingecko/endpoints/token-pools";
import { tokenPriceRequests, tokenPriceSchema } from "@/lib/coingecko/endpoints/token-price";
import type { AppConfig } from "@/lib/config/config";
import { getSellTokens } from "@/lib/solana/tokens";
import { rankPools } from "@/lib/spot/pools/main-pool";
import { tokenSide } from "@/lib/spot/pools/pools";
import { SPOT_POOLS_PER_TOKEN, SPOT_TOKEN_COUNT } from "../criteria";
import { SPOT_DEFAULT_TOKEN_PICKED_BY, SPOT_TOKEN_PICKED_BY } from "../picked-by";
import type { Recorder } from "../recorder";

export type ScreenToken = { token: PoolToken; pickedBy: string };

/**
 * The base tokens of the top pools, first come first kept, only those Coingecko links to a listed coin. A look-alike
 * token (a USDT symbol in other letters) can have a top pool by volume but has no listed coin.
 */
export function pickSpotTokens(pools: Pool[]): PoolToken[] {
  const tokens = new Map<string, PoolToken>();
  for (const pool of pools) {
    const { baseToken } = pool;
    if (tokens.size < SPOT_TOKEN_COUNT && baseToken.coingeckoCoinId !== undefined && !tokens.has(baseToken.address))
      tokens.set(baseToken.address, baseToken);
  }
  return [...tokens.values()];
}

/** DEFAULT_TOKEN_MINT, named by its own pools, so the demo opens on recorded data whatever the top pools are. */
async function defaultToken(recorder: Recorder, config: AppConfig): Promise<PoolToken> {
  const request = tokenPoolsRequest(config.coingecko.network, { tokenAddress: config.defaultTokenMint });
  const pools = await recorder.record(request, tokenPoolsSchema);
  const sides = pools.flatMap((pool) => [pool.baseToken, pool.quoteToken]);
  const token = sides.find((side) => side.address === config.defaultTokenMint);
  if (token === undefined)
    throw new Error("Coingecko lists no pool for DEFAULT_TOKEN_MINT, so the demo cannot open on it.");
  return token;
}

/** The tokens the spot screen is recorded for: the default token first, then the base tokens of the top pools. */
export async function pickScreenTokens(recorder: Recorder, config: AppConfig, pools: Pool[]): Promise<ScreenToken[]> {
  const first = await defaultToken(recorder, config);
  const others = pickSpotTokens(pools).filter((token) => token.address !== first.address);
  return [
    { token: first, pickedBy: SPOT_DEFAULT_TOKEN_PICKED_BY },
    ...others.map((token) => ({ token, pickedBy: SPOT_TOKEN_PICKED_BY })),
  ];
}

/**
 * What the spot screen reads: search by token symbol, each token's pools, every timeframe of the candles of its main pool and the next ranked pools on
 * the token's own side (the screen asks for the same side), prices.
 * The swap card's pre-trade cost prices the sold token, the bought token and SOL in their default pools: the pools of
 * every token are recorded above, and those of a sell token that is not one of them below. The token prices of each pair
 * are for the headline guard, which counts USDC and prices the network fee with SOL.
 */
export async function recordSpotScreen(recorder: Recorder, config: AppConfig, tokens: PoolToken[]): Promise<void> {
  const network = config.coingecko.network;
  for (const symbol of new Set(tokens.map((token) => token.symbol))) {
    await recorder.record(searchPoolsRequest(network, { query: symbol }), searchPoolsSchema);
  }
  for (const token of tokens) {
    const pools = await recorder.record(tokenPoolsRequest(network, { tokenAddress: token.address }), tokenPoolsSchema);
    // The main pool of the token first: it is the pool the chart opens with, so its candles are what the demo needs.
    for (const pool of rankPools(pools, token.address, poolRuleOf(config.spot)).slice(0, SPOT_POOLS_PER_TOKEN)) {
      const side = tokenSide(pool, token.address);
      for (const timeframe of OHLCV_TIMEFRAMES) {
        await recorder.record(
          poolOhlcvRequest(network, { poolAddress: pool.address, timeframe, token: side }),
          ohlcvSchema,
        );
      }
    }
  }
  const sellTokens = getSellTokens(config.solMint);
  for (const sell of sellTokens) {
    if (tokens.some((token) => token.address === sell.mint)) continue;
    await recorder.record(tokenPoolsRequest(network, { tokenAddress: sell.mint }), tokenPoolsSchema);
  }
  const addresses = [...tokens.map((token) => token.address), config.solMint];
  for (const request of tokenPriceRequests(network, addresses)) await recorder.record(request, tokenPriceSchema);
  for (const token of tokens) {
    for (const sell of sellTokens) {
      if (sell.mint === token.address) continue;
      const pair = [sell.mint, token.address, config.solMint];
      for (const request of tokenPriceRequests(network, pair)) await recorder.record(request, tokenPriceSchema);
    }
  }
}
