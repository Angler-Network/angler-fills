import { type Decision, createLimiter } from "./limiter";
import { type RateLimitGroup, groupOf } from "./groups";

export type RateLimitSettings = {
  windowSeconds: number;
  maxClients: number;
  /** Undefined: no header is trusted. */
  clientIpHeader: string | undefined;
  limits: Record<RateLimitGroup, number>;
};

const MS_PER_SECOND = 1000;
const UNKNOWN_CLIENT = "unknown";

/**
 * Next.js gives a proxy no socket. It copies the socket address into `x-forwarded-for` only when the request has none,
 * and a proxy in front appends the address it saw at the end. So the last entry is the one the nearest hop vouches for;
 * the entries before it are the caller's own words.
 */
export function clientIp(headers: Headers, trustedHeader: string | undefined): string {
  const trusted = trustedHeader === undefined ? null : headers.get(trustedHeader)?.trim();
  if (trusted) return trusted;
  const hops = headers.get("x-forwarded-for")?.split(",") ?? [];
  return hops.at(-1)?.trim() || UNKNOWN_CLIENT;
}

/** Counts the request against its group's budget for the client. A path outside every group is allowed and not counted. */
export function createRequestLimit(settings: RateLimitSettings) {
  const limiter = createLimiter(settings.windowSeconds * MS_PER_SECOND, settings.maxClients);
  return (pathname: string, headers: Headers, nowMs: number): Decision => {
    const group = groupOf(pathname);
    if (group === undefined) return { allowed: true };
    return limiter.hit(`${group}|${clientIp(headers, settings.clientIpHeader)}`, settings.limits[group], nowMs);
  };
}
