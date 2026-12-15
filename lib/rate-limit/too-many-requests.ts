import { apiFailure, failureResponse } from "@/lib/api/errors/api-error";
import type { Decision } from "./limiter";

/** The 429 answer of a request over its budget, with the seconds to wait in `retry-after`. */
export function tooManyRequests(decision: Extract<Decision, { allowed: false }>): ReturnType<typeof failureResponse> {
  return failureResponse(
    apiFailure("rate_limited", "Too many requests. Try again in a moment.", {
      headers: { "retry-after": String(decision.retryAfterSeconds) },
    }),
  );
}
