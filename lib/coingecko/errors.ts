export type CoingeckoErrorKind =
  "http" | "rate_limit" | "timeout" | "network" | "schema" | "fixture" | "config" | "input" | "budget";

/** Why a read the report did not send is missing: the report's own limit on Coingecko calls, not an answer of Coingecko. */
export const CALL_BUDGET_REACHED = "Coingecko call budget for one report reached";

/** Carries the failing endpoint path and status. It never carries the API key: the key travels in a header and is stripped from any text echoed back. */
export class CoingeckoError extends Error {
  readonly kind: CoingeckoErrorKind;
  readonly endpoint: string;
  readonly status: number | undefined;

  constructor(kind: CoingeckoErrorKind, endpoint: string, detail: string, status?: number) {
    super(`Coingecko ${kind} error on ${endpoint}${status === undefined ? "" : ` (${status})`}: ${detail}`);
    this.name = "CoingeckoError";
    this.kind = kind;
    this.endpoint = endpoint;
    this.status = status;
  }
}
