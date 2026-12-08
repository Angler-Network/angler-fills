import "server-only";
import type { z } from "zod";
import { CoingeckoError } from "@/lib/coingecko/errors";
import { HTTP_BAD_GATEWAY, HTTP_BAD_REQUEST } from "@/lib/http-status";

const NO_STORE = { "cache-control": "no-store" };

const BAD_REQUEST = "Invalid request.";
const BUSY = "Market data is busy. Try again in a moment.";
const UNAVAILABLE = "Market data is unavailable.";

function failure(error: string, status: number): Response {
  return Response.json({ error }, { status, headers: NO_STORE });
}

/**
 * Parses the query, runs one Coingecko read and answers with it. A failure becomes a fixed text: Coingecko's own
 * text is only logged, by kind, and never reaches the browser.
 */
export async function pretradeResponse<Q, A>(
  request: Request,
  query: z.ZodType<Q>,
  read: (query: Q) => Promise<A>,
): Promise<Response> {
  const parsed = query.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return failure(BAD_REQUEST, HTTP_BAD_REQUEST);
  try {
    return Response.json(await read(parsed.data), { headers: NO_STORE });
  } catch (error) {
    console.error("pretrade failed:", error instanceof CoingeckoError ? error.message : (error as Error).name);
    return failure(
      error instanceof CoingeckoError && error.kind === "rate_limit" ? BUSY : UNAVAILABLE,
      HTTP_BAD_GATEWAY,
    );
  }
}
