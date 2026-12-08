import "server-only";
import { ZodError } from "zod";
import { json } from "@/lib/api/json";
import { JupiterError } from "./client";
import {
  HTTP_BAD_REQUEST,
  HTTP_FORBIDDEN,
  HTTP_INTERNAL_SERVER_ERROR,
  HTTP_SERVICE_UNAVAILABLE,
  HTTP_TOO_MANY_REQUESTS,
  HTTP_UNAUTHORIZED,
} from "@/lib/http-status";

const UNAVAILABLE = "The swap service is unavailable.";

/**
 * Maps a failure to a response without leaking internals. Jupiter's own message passes through only for a
 * rejected request (a 4xx about the quote); rate limits, key problems and server errors get a fixed text.
 */
export function errorResponse(error: unknown) {
  if (error instanceof JupiterError) {
    if (error.status === HTTP_TOO_MANY_REQUESTS)
      return json({ error: "The swap service is busy. Try again in a moment." }, HTTP_TOO_MANY_REQUESTS);
    if (
      error.status === HTTP_UNAUTHORIZED ||
      error.status === HTTP_FORBIDDEN ||
      error.status >= HTTP_INTERNAL_SERVER_ERROR
    )
      return json({ error: UNAVAILABLE }, HTTP_SERVICE_UNAVAILABLE);
    return json({ error: error.message }, HTTP_BAD_REQUEST);
  }
  if (error instanceof ZodError)
    return json({ error: "Jupiter returned a response this app does not understand." }, HTTP_SERVICE_UNAVAILABLE);
  if (error instanceof DOMException && error.name === "TimeoutError")
    return json({ error: "The swap service took too long to answer." }, HTTP_SERVICE_UNAVAILABLE);
  return json({ error: UNAVAILABLE }, HTTP_SERVICE_UNAVAILABLE);
}
