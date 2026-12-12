/**
 * The /api routes that spend upstream calls (Coingecko, Angler, Jupiter, the Solana RPC), grouped by the budget they
 * share. A path in no group, such as /api/health, is not limited.
 */
const RATE_LIMIT_GROUPS = [
  // The report route counts a request itself, after it has looked in the cache: an answer from memory costs no upstream call.
  { name: "report", paths: ["/api/report"], countedIn: "route" },
  { name: "swap", paths: ["/api/swap"], countedIn: "proxy" },
  { name: "backtest", paths: ["/api/headline/backtest", "/api/headline/news-profile"], countedIn: "proxy" },
  { name: "gauge", paths: ["/api/gauge"], countedIn: "proxy" },
  // The replay route is the demo-mode twin of the arm poll, so it shares the poll's budget.
  { name: "arm", paths: ["/api/headline/arm", "/api/headline/replay"], countedIn: "proxy" },
  // The timeline of a trigger is read once per trigger, like its guard inputs.
  { name: "guard", paths: ["/api/headline/guard", "/api/headline/timeline"], countedIn: "proxy" },
  { name: "spot", paths: ["/api/spot"], countedIn: "proxy" },
  { name: "pretrade", paths: ["/api/pretrade"], countedIn: "proxy" },
] as const;

export type RateLimitGroup = (typeof RATE_LIMIT_GROUPS)[number]["name"];

/** Where a group is counted: in the proxy before the route runs, or by the route itself. */
export type LimitPlace = (typeof RATE_LIMIT_GROUPS)[number]["countedIn"];

export function placeOf(group: RateLimitGroup): LimitPlace {
  return RATE_LIMIT_GROUPS.find(({ name }) => name === group)?.countedIn ?? "proxy";
}

/** The path as the router reads it: percent escapes decoded and repeated slashes collapsed. An undecodable path stays as it is. */
function routedPath(pathname: string): string {
  let decoded = pathname;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    // A malformed escape matches no route, so the raw path is as good as any.
  }
  return decoded.replace(/\/{2,}/g, "/");
}

export function groupOf(pathname: string): RateLimitGroup | undefined {
  const routed = routedPath(pathname);
  return RATE_LIMIT_GROUPS.find(({ paths }) => paths.some((path) => routed === path || routed.startsWith(`${path}/`)))
    ?.name;
}
