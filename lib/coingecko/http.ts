import "server-only";
import { json } from "@/lib/api/json";
import { CoingeckoError } from "./errors";
import {
  HTTP_BAD_GATEWAY,
  HTTP_BAD_REQUEST,
  HTTP_GATEWAY_TIMEOUT,
  HTTP_NOT_FOUND,
  HTTP_TOO_MANY_REQUESTS,
} from "@/lib/http-status";

const UNAVAILABLE = "Market data is unavailable right now.";

/** Maps a failure to a fixed text and a status. The endpoint path and Coingecko's own message never reach the browser. */
export function errorResponse(error: unknown) {
  if (error instanceof CoingeckoError) {
    if (error.kind === "rate_limit")
      return json({ error: "Market data is busy. Try again in a moment." }, HTTP_TOO_MANY_REQUESTS);
    if (error.kind === "timeout") return json({ error: "Market data took too long to answer." }, HTTP_GATEWAY_TIMEOUT);
    if (error.kind === "fixture")
      return json({ error: "Demo mode has no recording for this request." }, HTTP_NOT_FOUND);
    if (error.kind === "input") return json({ error: "Invalid request." }, HTTP_BAD_REQUEST);
  }
  return json({ error: UNAVAILABLE }, HTTP_BAD_GATEWAY);
}
