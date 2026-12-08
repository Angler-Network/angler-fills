/**
 * The /api routes that spend upstream calls (Coingecko, Angler, Jupiter, the Solana RPC), grouped by the budget they
 * share. A path in no group, such as /api/health, is not limited.
 */
export const RATE_LIMIT_GROUPS = [
  { name: "report", paths: ["/api/report"] },
  { name: "swap", paths: ["/api/swap"] },
  { name: "backtest", paths: ["/api/headline/backtest"] },
  { name: "gauge", paths: ["/api/gauge"] },
  // The replay route is the demo-mode twin of the arm poll, so it shares the poll's budget.
  { name: "arm", paths: ["/api/headline/arm", "/api/headline/replay"] },
  { name: "guard", paths: ["/api/headline/guard"] },
  { name: "spot", paths: ["/api/spot"] },
  { name: "pretrade", paths: ["/api/pretrade"] },
] as const;

export type RateLimitGroup = (typeof RATE_LIMIT_GROUPS)[number]["name"];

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
