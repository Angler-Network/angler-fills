import { isSolanaAddress } from "@/lib/solana/base58";
import { CoingeckoError } from "./errors";

/** One path segment from a Solana address. Anything else could reach another endpoint, so it is refused. */
export function addressSegment(address: string, endpoint: string): string {
  if (!isSolanaAddress(address)) {
    throw new CoingeckoError("input", endpoint, "an address is not a base58 Solana address");
  }
  return encodeURIComponent(address);
}

export function networkSegment(network: string): string {
  return encodeURIComponent(network);
}
