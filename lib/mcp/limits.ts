import "server-only";
import { apiFailure, type ApiFailure } from "@/lib/api/errors/api-error";
import { getConfig } from "@/lib/config/config";
import type { Decision } from "@/lib/rate-limit/limiter";
import { reportDecision } from "@/lib/rate-limit/report-limit";
import { createRequestLimit } from "@/lib/rate-limit/request-limit";

/** The API path whose budget a tool spends: the tool is the same read, so it counts in the same group. */
const BUDGET_PATHS = { backtest: "/api/headline/backtest", pretrade: "/api/pretrade/pool" } as const;

let requestLimit: ReturnType<typeof createRequestLimit> | undefined;

function refusal(decision: Extract<Decision, { allowed: false }>): ApiFailure {
  return apiFailure("rate_limited", `Too many requests. Try again in ${decision.retryAfterSeconds} s.`, {
    headers: { "retry-after": String(decision.retryAfterSeconds) },
  });
}

/**
 * Counts a tool call against the budget of the API route it reads like, per client, with the limits of the API
 * (`RATE_LIMIT_*`). The counters are this route's own: the proxy that counts the API keeps its own. Null: go on.
 */
export function limitToolCall(request: Request, budget: keyof typeof BUDGET_PATHS): ApiFailure | null {
  requestLimit ??= createRequestLimit(getConfig().rateLimit);
  const decision = requestLimit(BUDGET_PATHS[budget], request.headers, Date.now());
  return decision.allowed ? null : refusal(decision);
}

/** Counts a report call: against the budget of cached reports when the wallet's report is in the cache, else of builds. */
export function limitReportCall(request: Request, wallet: string, isCached: boolean): ApiFailure | null {
  const decision = reportDecision(
    new Request(new URL(`/api/report/${wallet}`, request.url), { headers: request.headers }),
    isCached,
  );
  return decision.allowed ? null : refusal(decision);
}
