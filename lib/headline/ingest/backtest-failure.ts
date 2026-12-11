import { AnglerError } from "@/lib/angler/errors";
import { isUpstreamFailure } from "@/lib/api/upstream-failure";
import { CoingeckoError } from "@/lib/coingecko/errors";
import { retryAfterHeaders } from "@/lib/coingecko/site-limit";
import { isCoingeckoNotFound } from "@/lib/coingecko/get-or-null";
import { HeadlineInputError } from "@/lib/headline/errors";
import { HeadlineDataError } from "./data-error";
import {
  HTTP_BAD_REQUEST,
  HTTP_INTERNAL_SERVER_ERROR,
  HTTP_NOT_FOUND,
  HTTP_SERVICE_UNAVAILABLE,
  HTTP_TOO_MANY_REQUESTS,
} from "@/lib/http-status";

/** The body is `{ error }` with a fixed text, like the other routes, so `useApiQuery` shows it as it is. `kind` is for the log. */
export type BacktestFailure = {
  status: number;
  kind: string;
  body: { error: string };
  /** `retry-after` when the app's own limit stopped the read. */
  headers?: Record<string, string>;
};

function failure(status: number, kind: string, error: string): BacktestFailure {
  return { status, kind, body: { error } };
}

export function invalidRule(issues: readonly string[]): BacktestFailure {
  return failure(HTTP_BAD_REQUEST, "invalid_rule", `The rule is not valid: ${issues.join("; ")}.`);
}

/** The provider that failed, so the reader knows which one to blame and the log does not need to say. */
function providerOf(error: unknown): string {
  return error instanceof AnglerError ? "Angler" : "Coingecko";
}

/** Fixed texts: an upstream error can name a path with the token or a URL of a provider. Only a rule's own issues are sent. */
export function toBacktestFailure(error: unknown): BacktestFailure {
  if (error instanceof HeadlineInputError) return invalidRule(error.issues);
  if (error instanceof HeadlineDataError) return failure(HTTP_NOT_FOUND, error.kind, error.message);
  if (isCoingeckoNotFound(error)) return failure(HTTP_NOT_FOUND, "no_pool", "No pool found for this token.");
  if (error instanceof CoingeckoError && error.kind === "fixture") {
    return failure(HTTP_NOT_FOUND, "no_demo_data", "Demo mode has no recorded data for this token.");
  }
  if ((error instanceof CoingeckoError || error instanceof AnglerError) && error.kind === "rate_limit") {
    return {
      ...failure(
        HTTP_TOO_MANY_REQUESTS,
        "rate_limited",
        `${providerOf(error)} is rate limiting this app. Try again in a minute.`,
      ),
      headers: retryAfterHeaders(error),
    };
  }
  return isUpstreamFailure(error)
    ? failure(
        HTTP_SERVICE_UNAVAILABLE,
        "upstream_failed",
        `${providerOf(error)} did not answer with usable data. Try again in a moment.`,
      )
    : failure(HTTP_INTERNAL_SERVER_ERROR, "backtest_failed", "The backtest could not be run.");
}
