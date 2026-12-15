import { AnglerError } from "@/lib/angler/errors";
import { type ApiFailure, apiFailure, invalidQueryLines } from "@/lib/api/errors/api-error";
import { isUpstreamFailure } from "@/lib/api/errors/upstream-failure";
import { CoingeckoError } from "@/lib/coingecko/errors";
import { retryAfterHeaders } from "@/lib/coingecko/site-limit";
import { isCoingeckoNotFound } from "@/lib/coingecko/get-or-null";
import { HeadlineInputError } from "@/lib/headline/engine/errors";
import { HeadlineDataError } from "../data-error";

/** The provider that failed, so the reader knows which one to blame and the log does not need to say. */
function providerOf(error: unknown): string {
  return error instanceof AnglerError ? "Angler" : "Coingecko";
}

/** Fixed texts: an upstream error can name a path with the token or a URL of a provider. Only a rule's own issues are sent. */
export function toBacktestFailure(error: unknown): ApiFailure {
  if (error instanceof HeadlineInputError) return invalidQueryLines(error.issues);
  if (error instanceof HeadlineDataError) return apiFailure(error.kind, error.message);
  if (isCoingeckoNotFound(error)) return apiFailure("no_pool", "No pool found for this token.");
  if (error instanceof CoingeckoError && error.kind === "fixture") {
    return apiFailure("no_demo_data", "Demo mode has no recorded data for this token.");
  }
  if ((error instanceof CoingeckoError || error instanceof AnglerError) && error.kind === "rate_limit") {
    return apiFailure("rate_limited", `${providerOf(error)} is rate limiting this app. Try again in a minute.`, {
      headers: retryAfterHeaders(error),
    });
  }
  return isUpstreamFailure(error)
    ? apiFailure("upstream_failed", `${providerOf(error)} did not answer with usable data. Try again in a moment.`)
    : apiFailure("internal_error", "The backtest could not be run.");
}
