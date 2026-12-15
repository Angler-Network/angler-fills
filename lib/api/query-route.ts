import "server-only";
import type { z } from "zod";
import { failureResponse, invalidInput } from "./errors/api-error";
import { json } from "./json";

export function queryParams(request: Request): Record<string, string> {
  return Object.fromEntries(new URL(request.url).searchParams);
}

type QueryRoute<Q, A> = {
  read: (query: Q) => Promise<A>;
  /** The answer to a failed read of the parsed query. */
  onError: (error: unknown, query: Q) => Response;
};

/** Parses the query, runs one read and answers with it as JSON. A failure is the route's own `onError`. */
export async function queryRoute<Q, A>(
  request: Request,
  schema: z.ZodType<Q>,
  { read, onError }: QueryRoute<Q, A>,
): Promise<Response> {
  const query = queryParams(request);
  const parsed = schema.safeParse(query);
  if (!parsed.success) return failureResponse(invalidInput("invalid_query", parsed.error.issues, query));
  try {
    return json(await read(parsed.data));
  } catch (error) {
    return onError(error, parsed.data);
  }
}
