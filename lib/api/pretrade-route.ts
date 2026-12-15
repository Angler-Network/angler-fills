import "server-only";
import type { z } from "zod";
import { apiFailure, failureResponse } from "@/lib/api/errors/api-error";
import { describeError } from "@/lib/api/errors/describe-error";
import { BusyError } from "@/lib/api/errors/busy-error";
import { queryRoute } from "@/lib/api/query-route";
import { errorResponse, NOT_FOUND, type NotFound } from "@/lib/coingecko/http";

function onErrorWith(notFound: NotFound) {
  return (error: unknown): Response => {
    if (error instanceof BusyError) {
      return failureResponse(
        apiFailure("busy", error.message, { headers: { "retry-after": String(error.retryAfterSeconds) } }),
      );
    }
    console.error("pretrade failed:", describeError(error));
    return errorResponse(error, notFound);
  };
}

/**
 * Parses the query, runs one Coingecko read and answers with it. A failure becomes a fixed text: Coingecko's own
 * text is only logged, by kind, and never reaches the browser. `notFound` is the answer of a Coingecko 404 on this route,
 * or a function of the query that builds it.
 */
export function pretradeResponse<Q, A>(
  request: Request,
  query: z.ZodType<Q>,
  read: (query: Q) => Promise<A>,
  notFound: NotFound | ((query: Q) => NotFound) = NOT_FOUND.pool,
): Promise<Response> {
  return queryRoute(request, query, {
    read,
    onError: (error, asked) => onErrorWith(typeof notFound === "function" ? notFound(asked) : notFound)(error),
  });
}
