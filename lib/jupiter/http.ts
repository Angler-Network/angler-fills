import "server-only";
import { ZodError } from "zod";
import { json } from "@/lib/api/json";
import { JupiterError } from "./client";

const UNAVAILABLE = "The swap service is unavailable.";

/**
 * Maps a failure to a response without leaking internals. Jupiter's own message passes through only for a
 * rejected request (a 4xx about the quote); rate limits, key problems and server errors get a fixed text.
 */
export function errorResponse(error: unknown) {
  if (error instanceof JupiterError) {
    if (error.status === 429) return json({ error: "The swap service is busy. Try again in a moment." }, 429);
    if (error.status === 401 || error.status === 403 || error.status >= 500) return json({ error: UNAVAILABLE }, 502);
    return json({ error: error.message }, 400);
  }
  if (error instanceof ZodError)
    return json({ error: "Jupiter returned a response this app does not understand." }, 502);
  if (error instanceof DOMException && error.name === "TimeoutError")
    return json({ error: "The swap service took too long to answer." }, 504);
  return json({ error: UNAVAILABLE }, 502);
}
