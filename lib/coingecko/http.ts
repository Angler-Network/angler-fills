import "server-only";
import { json } from "@/lib/api/json";
import { CoingeckoError } from "./errors";

const UNAVAILABLE = "Market data is unavailable right now.";

/** Maps a failure to a fixed text and a status. The endpoint path and Coingecko's own message never reach the browser. */
export function errorResponse(error: unknown) {
  if (error instanceof CoingeckoError) {
    if (error.kind === "rate_limit") return json({ error: "Market data is busy. Try again in a moment." }, 429);
    if (error.kind === "timeout") return json({ error: "Market data took too long to answer." }, 504);
    if (error.kind === "fixture") return json({ error: "Demo mode has no recording for this request." }, 404);
    if (error.kind === "input") return json({ error: "Invalid request." }, 400);
  }
  return json({ error: UNAVAILABLE }, 502);
}
