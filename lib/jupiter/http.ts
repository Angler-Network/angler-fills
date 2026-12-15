import "server-only";
import { ZodError } from "zod";
import { type ApiFailure, apiFailure, failureResponse } from "@/lib/api/errors/api-error";
import { JupiterError } from "./client";
import {
  HTTP_FORBIDDEN,
  HTTP_INTERNAL_SERVER_ERROR,
  HTTP_TOO_MANY_REQUESTS,
  HTTP_UNAUTHORIZED,
} from "@/lib/shared/http-status";

const UNAVAILABLE = "The swap service is unavailable.";

/**
 * Maps a failure to an answer without leaking internals. Jupiter's own message passes through only for a
 * rejected request (a 4xx about the quote); rate limits, key problems and server errors get a fixed text.
 */
export function toJupiterFailure(error: unknown): ApiFailure {
  if (error instanceof JupiterError) {
    if (error.status === HTTP_TOO_MANY_REQUESTS)
      return apiFailure("rate_limited", "The swap service is busy. Try again in a moment.");
    if (
      error.status === HTTP_UNAUTHORIZED ||
      error.status === HTTP_FORBIDDEN ||
      error.status >= HTTP_INTERNAL_SERVER_ERROR
    )
      return apiFailure("upstream_failed", UNAVAILABLE);
    return apiFailure("swap_rejected", error.message);
  }
  if (error instanceof ZodError)
    return apiFailure("upstream_failed", "Jupiter returned a response this app does not understand.");
  if (error instanceof DOMException && error.name === "TimeoutError")
    return apiFailure("upstream_failed", "The swap service took too long to answer.");
  return apiFailure("upstream_failed", UNAVAILABLE);
}

export function errorResponse(error: unknown): Response {
  return failureResponse(toJupiterFailure(error));
}
