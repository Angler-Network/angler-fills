import { z } from "zod";
import { CoingeckoError } from "../errors";
import type { CoingeckoRequest } from "../request";

const COIN_ENDPOINT = "/coins/{id}";
const COIN_PATH_PREFIX = "/coins/";

export function isCoinRequest(request: CoingeckoRequest): boolean {
  return request.path.startsWith(COIN_PATH_PREFIX);
}

/**
 * The listed coin Coingecko links to a token (`coingecko_coin_id`). Its name is the one news is matched on: the onchain
 * name of a token can differ (the SOL token is called "Wrapped SOL", the coin "Solana"). Only the name is asked for.
 */
export function coinRequest(coinId: string): CoingeckoRequest {
  if (!/^[a-z0-9][a-z0-9._-]*$/.test(coinId)) {
    throw new CoingeckoError("input", COIN_ENDPOINT, "a coin id is not a Coingecko coin id");
  }
  return {
    path: `${COIN_PATH_PREFIX}${encodeURIComponent(coinId)}`,
    query: {
      localization: false,
      tickers: false,
      market_data: false,
      community_data: false,
      developer_data: false,
      sparkline: false,
    },
  };
}

export const coinSchema = z
  .object({ id: z.string(), name: z.string().min(1) })
  .transform(({ id, name }) => ({ id, name }));

export type Coin = z.infer<typeof coinSchema>;
