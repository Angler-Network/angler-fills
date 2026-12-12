import { json } from "@/lib/api/json";
import { HTTP_TOO_MANY_REQUESTS } from "@/lib/http-status";
import type { Decision } from "./limiter";

/** The 429 answer of a request over its budget, with the seconds to wait in `retry-after`. */
export function tooManyRequests(decision: Extract<Decision, { allowed: false }>): ReturnType<typeof json> {
  return json({ error: "Too many requests. Try again in a moment." }, HTTP_TOO_MANY_REQUESTS, {
    "retry-after": String(decision.retryAfterSeconds),
  });
}
