import "server-only";
import { json } from "@/lib/api/json";
import { CoingeckoError } from "./errors";
import { isCoingeckoNotFound } from "./get-or-null";
import { HTTP_BAD_REQUEST, HTTP_NOT_FOUND, HTTP_SERVICE_UNAVAILABLE, HTTP_TOO_MANY_REQUESTS } from "@/lib/http-status";

const NO_POOL = "No pool found for this token.";
const NO_ANSWER = "The market data service did not answer. Try again in a moment.";

/**
 * Maps a failure to a fixed text and a status. The endpoint path and Coingecko's own message never reach the browser.
 * "No such token or pool" is a 404, so the page can tell it from a service that is down (503, see `http-status.ts`).
 */
export function errorResponse(error: unknown) {
  if (isCoingeckoNotFound(error)) return json({ error: NO_POOL }, HTTP_NOT_FOUND);
  if (error instanceof CoingeckoError) {
    if (error.kind === "rate_limit")
      return json({ error: "Market data is busy. Try again in a moment." }, HTTP_TOO_MANY_REQUESTS);
    if (error.kind === "timeout")
      return json(
        { error: "The market data service took too long to answer. Try again in a moment." },
        HTTP_SERVICE_UNAVAILABLE,
      );
    if (error.kind === "fixture")
      return json({ error: "Demo mode has no recording for this request." }, HTTP_NOT_FOUND);
    if (error.kind === "input") return json({ error: "Invalid request." }, HTTP_BAD_REQUEST);
  }
  return json({ error: NO_ANSWER }, HTTP_SERVICE_UNAVAILABLE);
}
