import "server-only";
import { type ApiFailure, apiFailure, failureResponse } from "@/lib/api/api-error";
import type { ApiErrorCode } from "@/lib/api/error-codes";
import { isUpstreamFailure } from "@/lib/api/upstream-failure";
import { CoingeckoError } from "./errors";
import { isCoingeckoNotFound } from "./get-or-null";
import { NO_RECORDING_TEXT } from "./no-recording";
import { retryAfterHeaders } from "./site-limit";

type NotFound = { code: ApiErrorCode; message: string };

/** What Coingecko did not find, by route: a missing pool or price must not read as a problem of the token. */
export const NOT_FOUND = {
  pool: { code: "no_pool", message: "No pool found for this token." },
  candles: { code: "no_candles", message: "No candles for this pool." },
  price: { code: "no_price", message: "No price for this token." },
  poolData: { code: "no_pool_data", message: "No pool data for this pool." },
} as const satisfies Record<string, NotFound>;

const NO_ANSWER = "The market data service did not answer. Try again in a moment.";

/**
 * Maps a failure to a code, a fixed text and its status. The endpoint path and Coingecko's own message never reach the
 * browser. A 404 is "not found" with the code of the route (`notFound`), so the page can tell it from a service that is
 * down (503, see `http-status.ts`). A failure that is ours (a missing key, a bug) is 500, never "try again".
 */
export function toCoingeckoFailure(error: unknown, notFound: NotFound = NOT_FOUND.pool): ApiFailure {
  if (isCoingeckoNotFound(error)) return apiFailure(notFound.code, notFound.message);
  if (error instanceof CoingeckoError) {
    if (error.kind === "rate_limit") {
      return apiFailure("rate_limited", "Market data is busy. Try again in a moment.", {
        headers: retryAfterHeaders(error),
      });
    }
    if (error.kind === "timeout") {
      return apiFailure("upstream_failed", "The market data service took too long to answer. Try again in a moment.");
    }
    if (error.kind === "fixture") return apiFailure("no_demo_data", NO_RECORDING_TEXT);
    if (error.kind === "input") return apiFailure("invalid_query", "The request is not valid.");
  }
  if (isUpstreamFailure(error)) return apiFailure("upstream_failed", NO_ANSWER);
  return apiFailure("internal_error", "An internal error stopped this request.");
}

export function errorResponse(error: unknown, notFound?: NotFound): Response {
  return failureResponse(toCoingeckoFailure(error, notFound));
}
