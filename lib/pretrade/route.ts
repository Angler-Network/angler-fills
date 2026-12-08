import "server-only";
import type { z } from "zod";
import { describeError } from "@/lib/api/describe-error";
import { json } from "@/lib/api/json";
import { queryRoute } from "@/lib/api/query-route";
import { CoingeckoError } from "@/lib/coingecko/errors";
import { HTTP_BAD_GATEWAY } from "@/lib/http-status";

const BAD_REQUEST = "Invalid request.";
const BUSY = "Market data is busy. Try again in a moment.";
const UNAVAILABLE = "Market data is unavailable.";

function onError(error: unknown): Response {
  console.error("pretrade failed:", describeError(error));
  return json(
    { error: error instanceof CoingeckoError && error.kind === "rate_limit" ? BUSY : UNAVAILABLE },
    HTTP_BAD_GATEWAY,
  );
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
