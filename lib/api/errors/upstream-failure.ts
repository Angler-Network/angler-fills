import { AnglerError } from "@/lib/angler/errors";
import { CoingeckoError } from "@/lib/coingecko/errors";

/**
 * True when a data provider failed to answer with usable data (HTTP error, timeout, network, unreadable body).
 * A config or input error is a broken deploy or a bug of ours, not the provider's: the user must not be told to retry.
 */
export function isUpstreamFailure(error: unknown): boolean {
  return (
    (error instanceof CoingeckoError || error instanceof AnglerError) &&
    error.kind !== "config" &&
    error.kind !== "input"
  );
}
