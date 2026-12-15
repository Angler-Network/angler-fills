import { type Decision, createLimiter } from "./limiter";
import { clientIp } from "./client-ip";
import { type LimitPlace, type RateLimitGroup, groupOf, placeOf } from "./groups";
import { MS_PER_SECOND } from "@/lib/shared/time";

export type RateLimitSettings = {
  windowSeconds: number;
  maxClients: number;
  /** Undefined: no header is trusted. */
  clientIpHeader: string | undefined;
  limits: Record<RateLimitGroup, number>;
  /** Reports served from the cache, per client per window. Generous: they cost no upstream call. */
  reportCachedPerClient: number;
  /** Reports built (not cached), for all clients together per window: each is up to `REPORT_MAX_COINGECKO_CALLS` Coingecko calls on the shared key. */
  reportBuildsGlobal: number;
};

/**
 * Counts the request against its group's budget for the client. A path outside every group is allowed and not counted,
 * and so is a group that the other place counts (`place` is the one this limit is for).
 */
export function createRequestLimit(settings: RateLimitSettings, place: LimitPlace = "proxy") {
  const limiter = createLimiter(settings.windowSeconds * MS_PER_SECOND, settings.maxClients);
  return (pathname: string, headers: Headers, nowMs: number): Decision => {
    const group = groupOf(pathname);
    if (group === undefined || placeOf(group) !== place) return { allowed: true };
    return limiter.hit(`${group}|${clientIp(headers, settings.clientIpHeader)}`, settings.limits[group], nowMs);
  };
}
