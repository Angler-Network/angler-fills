import { clientIp } from "./client-ip";
import { type Decision, createLimiter } from "./limiter";
import { createRequestLimit, type RateLimitSettings } from "./request-limit";
import { MS_PER_SECOND } from "@/lib/shared/time";

/**
 * The three budgets of the report route, which counts its own requests after it has looked in the cache:
 * a report served from memory counts against a generous per-client budget; a report that has to be built counts
 * against the per-client budget of builds and against one budget for all clients together, because a build costs up to
 * `REPORT_MAX_COINGECKO_CALLS` calls on the key every page shares.
 */
export function createReportLimits(settings: RateLimitSettings) {
  const windowMs = settings.windowSeconds * MS_PER_SECOND;
  const builds = createRequestLimit(settings, "route");
  const cached = createLimiter(windowMs, settings.maxClients);
  const global = createLimiter(windowMs, 1);
  return (pathname: string, headers: Headers, isCached: boolean, nowMs: number): Decision => {
    if (isCached) {
      const key = `report-cached|${clientIp(headers, settings.clientIpHeader)}`;
      return cached.hit(key, settings.reportCachedPerClient, nowMs);
    }
    const perClient = builds(pathname, headers, nowMs);
    return perClient.allowed ? global.hit("report-builds", settings.reportBuildsGlobal, nowMs) : perClient;
  };
}
