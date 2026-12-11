import "server-only";
import { getConfig } from "@/lib/config";
import { createReportLimits } from "./report-limits";
import { tooManyRequests } from "./too-many-requests";

let limits: ReturnType<typeof createReportLimits> | undefined;

/** Counts a report request, as a cached one or as a build, and answers 429 when a budget is spent. Null: go on. */
export function limitReportRequest(request: Request, isCached: boolean): ReturnType<typeof tooManyRequests> | null {
  limits ??= createReportLimits(getConfig().rateLimit);
  const decision = limits(new URL(request.url).pathname, request.headers, isCached, Date.now());
  return decision.allowed ? null : tooManyRequests(decision);
}
