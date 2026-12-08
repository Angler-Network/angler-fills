import "server-only";
import type { z } from "zod";
import { HTTP_BAD_REQUEST } from "@/lib/http-status";
import { json } from "./json";

export function queryParams(request: Request): Record<string, string> {
  return Object.fromEntries(new URL(request.url).searchParams);
}

type QueryRoute<Q, A> = {
  /** The text of the 400 answer for a query that does not match the schema. */
  invalid: string;
  read: (query: Q) => Promise<A>;
  onError: (error: unknown) => Response;
};

/** Parses the query, runs one read and answers with it as JSON. A failure is the route's own `onError`. */
export async function queryRoute<Q, A>(
  request: Request,
  schema: z.ZodType<Q>,
  { invalid, read, onError }: QueryRoute<Q, A>,
): Promise<Response> {
  const parsed = schema.safeParse(queryParams(request));
  if (!parsed.success) return json({ error: invalid }, HTTP_BAD_REQUEST);
  try {
    return json(await read(parsed.data));
  } catch (error) {
    return onError(error);
  }
}
