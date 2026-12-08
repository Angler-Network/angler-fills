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

export function groupOf(pathname: string): RateLimitGroup | undefined {
  return RATE_LIMIT_GROUPS.find(({ paths }) =>
    paths.some((path) => pathname === path || pathname.startsWith(`${path}/`)),
  )?.name;
}
