import "server-only";
import { POOL_INCLUDE, poolSchema } from "./pool";
import { addressSegment, networkSegment } from "../path";
import type { CoingeckoRequest } from "../request";

export function poolRequest(network: string, poolAddress: string): CoingeckoRequest {
  const pool = addressSegment(poolAddress, "/onchain/networks/{network}/pools/{pool}");
  return { path: `/onchain/networks/${networkSegment(network)}/pools/${pool}`, query: { include: POOL_INCLUDE } };
}

export { poolSchema };
