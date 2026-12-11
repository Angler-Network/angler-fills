import { CoingeckoError } from "./errors";

const WINDOW_MS = 60_000;
const MS_PER_SECOND = 1000;

/** The site-wide limit on Coingecko calls was used up. It is a `rate_limit` for every route, and says when to come back. */
export class SiteLimitError extends CoingeckoError {
  readonly retryAfterSeconds: number;

  constructor(endpoint: string, retryAfterSeconds: number) {
    super("rate_limit", endpoint, "the site-wide limit on Coingecko calls per minute is used up");
    this.name = "SiteLimitError";
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

/** The `retry-after` header of a failure that carries one, for the routes that answer 429. */
export function retryAfterHeaders(error: unknown): Record<string, string> {
  return error instanceof SiteLimitError ? { "retry-after": String(error.retryAfterSeconds) } : {};
}

const calls: number[] = [];

function prune(now: number): void {
  while (calls.length > 0 && (calls[0] as number) <= now - WINDOW_MS) calls.shift();
}

/**
 * Counts one live call against the calls of the last minute, for the whole server. At `limit` it throws
 * `SiteLimitError` and counts nothing, so a read that needs many calls stops at its first refused call and the route
 * answers 429, never a half-built result. Called for a call that goes upstream only: the server's own cache answers the
 * others before it.
 */
export function takeSiteCall(limit: number, endpoint: string, now = Date.now()): void {
  prune(now);
  if (calls.length >= limit) {
    const oldest = calls[0] as number;
    throw new SiteLimitError(endpoint, Math.max(1, Math.ceil((oldest + WINDOW_MS - now) / MS_PER_SECOND)));
  }
  calls.push(now);
}

/** For tests: forgets every counted call. */
export function resetSiteLimit(): void {
  calls.length = 0;
}
