import { type ApiFailure, apiFailure } from "@/lib/api/errors/api-error";
import { CoingeckoError } from "@/lib/coingecko/errors";
import { retryAfterHeaders } from "@/lib/coingecko/site-limit";

/** The wallet in the path is not an address. */
export const invalidWallet = (): ApiFailure =>
  apiFailure("invalid_wallet", "The wallet is not a base58 Solana address.", {
    fields: { wallet: "must be a base58 Solana address" },
  });

/** Fixed texts: an upstream error can name a path with the wallet or an RPC url with a provider key. */
export function toReportFailure(error: unknown): ApiFailure {
  if (error instanceof CoingeckoError) {
    if (error.kind === "fixture") {
      return apiFailure("no_demo_data", "Demo mode has no recorded data for this wallet.");
    }
    if (error.kind === "rate_limit") {
      return apiFailure("rate_limited", "Coingecko is rate limiting this app. Try again in a minute.", {
        headers: retryAfterHeaders(error),
      });
    }
    if (error.kind !== "config" && error.kind !== "input") {
      return apiFailure("upstream_failed", "Coingecko did not answer with usable data. Try again in a moment.");
    }
  }
  return apiFailure("internal_error", "The report could not be built.");
}
