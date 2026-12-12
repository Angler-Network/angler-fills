import "server-only";
import { isUpstreamFailure } from "@/lib/api/upstream-failure";
import { json } from "@/lib/api/json";
import { CoingeckoError } from "./errors";
import { isCoingeckoNotFound } from "./get-or-null";
import { NO_RECORDING_TEXT } from "./no-recording";
import { retryAfterHeaders } from "./site-limit";
import {
  HTTP_BAD_REQUEST,
  HTTP_INTERNAL_SERVER_ERROR,
  HTTP_NOT_FOUND,
  HTTP_SERVICE_UNAVAILABLE,
  HTTP_TOO_MANY_REQUESTS,
} from "@/lib/http-status";

/** What Coingecko did not find, by route: a missing pool or price must not read as a problem of the token. */
export const NOT_FOUND_TEXT = {
  pool: "No pool found for this token.",
  candles: "No candles for this pool.",
  price: "No price for this token.",
  poolData: "No pool data for this pool.",
} as const;

const NO_ANSWER = "The market data service did not answer. Try again in a moment.";
const INTERNAL = "An internal error stopped this request.";

/**
 * Maps a failure to a fixed text and a status. The endpoint path and Coingecko's own message never reach the browser.
 * A 404 is "not found" with the text of the route (`notFound`), so the page can tell it from a service that is down
 * (503, see `http-status.ts`). A failure that is ours (a missing key, a bug) is 500, never "try again".
 */
export function errorResponse(error: unknown, notFound: string = NOT_FOUND_TEXT.pool) {
  if (isCoingeckoNotFound(error)) return json({ error: notFound }, HTTP_NOT_FOUND);
  if (error instanceof CoingeckoError) {
    if (error.kind === "rate_limit")
      return json(
        { error: "Market data is busy. Try again in a moment." },
        HTTP_TOO_MANY_REQUESTS,
        retryAfterHeaders(error),
      );
    if (error.kind === "timeout")
      return json(
        { error: "The market data service took too long to answer. Try again in a moment." },
        HTTP_SERVICE_UNAVAILABLE,
      );
    if (error.kind === "fixture") return json({ error: NO_RECORDING_TEXT }, HTTP_NOT_FOUND);
    if (error.kind === "input") return json({ error: "Invalid request." }, HTTP_BAD_REQUEST);
  }
  if (isUpstreamFailure(error)) return json({ error: NO_ANSWER }, HTTP_SERVICE_UNAVAILABLE);
  return json({ error: INTERNAL }, HTTP_INTERNAL_SERVER_ERROR);
}
