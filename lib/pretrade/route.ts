import "server-only";
import type { z } from "zod";
import { describeError } from "@/lib/api/describe-error";
import { queryRoute } from "@/lib/api/query-route";
import { errorResponse } from "@/lib/coingecko/http";

const BAD_REQUEST = "Invalid request.";

function onError(error: unknown): Response {
  console.error("pretrade failed:", describeError(error));
  return errorResponse(error);
}

/**
 * Parses the query, runs one Coingecko read and answers with it. A failure becomes a fixed text: Coingecko's own
 * text is only logged, by kind, and never reaches the browser.
 */
export function pretradeResponse<Q, A>(
  request: Request,
  query: z.ZodType<Q>,
  read: (query: Q) => Promise<A>,
): Promise<Response> {
  return queryRoute(request, query, { invalid: BAD_REQUEST, read, onError });
}
