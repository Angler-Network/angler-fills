import "server-only";
import { getConfig } from "@/lib/config";
import { createRequestLimit } from "./request-limit";
import { tooManyRequests } from "./too-many-requests";

let limit: ReturnType<typeof createRequestLimit> | undefined;

/** Counts a report request that has to be built, and answers 429 when the client is over its budget. Null: go on. */
export function limitReportRequest(request: Request): ReturnType<typeof tooManyRequests> | null {
  limit ??= createRequestLimit(getConfig().rateLimit, "route");
  const decision = limit(new URL(request.url).pathname, request.headers, Date.now());
  return decision.allowed ? null : tooManyRequests(decision);
}
