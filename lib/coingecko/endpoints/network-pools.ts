import "server-only";
import { POOL_INCLUDE, poolListSchema } from "./pool";
import { networkSegment } from "../path";
import type { CoingeckoRequest } from "../request";

type NetworkPoolsSort = "h24_tx_count_desc" | "h24_volume_usd_desc";
export type NetworkPoolsArgs = { sort?: NetworkPoolsSort; page?: number };

export function networkPoolsRequest(network: string, { sort, page }: NetworkPoolsArgs = {}): CoingeckoRequest {
  return { path: `/onchain/networks/${networkSegment(network)}/pools`, query: { include: POOL_INCLUDE, sort, page } };
}

export { poolListSchema as networkPoolsSchema };
