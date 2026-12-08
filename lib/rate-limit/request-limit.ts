import { type Decision, createLimiter } from "./limiter";
import { clientIp } from "./client-ip";
import { type RateLimitGroup, groupOf } from "./groups";

export type RateLimitSettings = {
  windowSeconds: number;
  maxClients: number;
  /** Undefined: no header is trusted. */
  clientIpHeader: string | undefined;
  limits: Record<RateLimitGroup, number>;
};

const MS_PER_SECOND = 1000;
/** Counts the request against its group's budget for the client. A path outside every group is allowed and not counted. */
export function createRequestLimit(settings: RateLimitSettings) {
  const limiter = createLimiter(settings.windowSeconds * MS_PER_SECOND, settings.maxClients);
  return (pathname: string, headers: Headers, nowMs: number): Decision => {
    const group = groupOf(pathname);
    if (group === undefined) return { allowed: true };
    return limiter.hit(`${group}|${clientIp(headers, settings.clientIpHeader)}`, settings.limits[group], nowMs);
  };
}
