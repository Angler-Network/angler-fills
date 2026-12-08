import "server-only";
import type { z } from "zod";
import { describeError } from "@/lib/api/describe-error";
import { BusyError } from "@/lib/api/busy-error";
import { json } from "@/lib/api/json";
import { queryRoute } from "@/lib/api/query-route";
import { errorResponse, NOT_FOUND_TEXT } from "@/lib/coingecko/http";
import { HTTP_SERVICE_UNAVAILABLE } from "@/lib/http-status";

const BAD_REQUEST = "Invalid request.";

function onErrorWith(notFound: string) {
  return (error: unknown): Response => {
    if (error instanceof BusyError) {
      return json({ error: error.message }, HTTP_SERVICE_UNAVAILABLE, {
        "retry-after": String(error.retryAfterSeconds),
      });
    }
    console.error("pretrade failed:", describeError(error));
    return errorResponse(error, notFound);
  };
}

/**
 * Parses the query, runs one Coingecko read and answers with it. A failure becomes a fixed text: Coingecko's own
 * text is only logged, by kind, and never reaches the browser. `notFound` is the text of a Coingecko 404 on this route.
 */
export function pretradeResponse<Q, A>(
  request: Request,
  query: z.ZodType<Q>,
  read: (query: Q) => Promise<A>,
  notFound: string = NOT_FOUND_TEXT.pool,
): Promise<Response> {
  return queryRoute(request, query, { invalid: BAD_REQUEST, read, onError: onErrorWith(notFound) });
}
