import { z } from "zod";
import { HTTP_TOO_MANY_REQUESTS } from "@/lib/http-status";

const apiErrorSchema = z.object({ error: z.string() });

/** The text a failed answer carries. Undefined when the body has none. */
export type ErrorReader = (body: unknown) => string | undefined;

const fixedServerText: ErrorReader = (body) => {
  const error = apiErrorSchema.safeParse(body);
  return error.success ? error.data.error : undefined;
};

const NO_CONNECTION = "No connection. Try again.";

/**
 * `fetch` for one of our own routes: a request that never reached the server says so in words, not with the browser's
 * "Failed to fetch" (a `TypeError`). Any other rejection, an abort included, is thrown as it is.
 */
export async function fetchRoute(url: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (error) {
    if (error instanceof TypeError) throw new Error(NO_CONNECTION);
    throw error;
  }
}

/** A rate limited answer that says when to come back (`retry-after`, whole seconds): the page can count down and ask again. */
export class RateLimitedError extends Error {
  readonly retryAfterSeconds: number;

  constructor(retryAfterSeconds: number) {
    super(`Too many requests. Try again in ${retryAfterSeconds} s.`);
    this.name = "RateLimitedError";
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

function retryAfterSeconds(response: Response): number | null {
  const seconds = Number(response.headers.get("retry-after"));
  return response.status === HTTP_TOO_MANY_REQUESTS && Number.isInteger(seconds) && seconds >= 1 ? seconds : null;
}

/** Reads the JSON body of one of our own /api routes. A failed response throws its fixed server text, or `fallback`. */
export async function readApiJson(
  response: Response,
  fallback: string,
  readError: ErrorReader = fixedServerText,
): Promise<unknown> {
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const wait = retryAfterSeconds(response);
    throw wait === null ? new Error(readError(body) ?? fallback) : new RateLimitedError(wait);
  }
  return body;
}

type GetApiJsonTexts = {
  /** Thrown when the request fails and the server sent no text. */
  failed: string;
  /** Thrown when the answer does not match the schema. */
  unreadable: string;
  /** For a route whose error text is not in `error`. */
  readError?: ErrorReader;
};

/** GETs one of our own /api routes and validates the answer. */
export async function getApiJson<T>(
  url: string,
  schema: z.ZodType<T>,
  signal: AbortSignal,
  { failed, unreadable, readError }: GetApiJsonTexts,
): Promise<T> {
  const parsed = schema.safeParse(await readApiJson(await fetchRoute(url, { signal }), failed, readError));
  if (!parsed.success) throw new Error(unreadable);
  return parsed.data;
}
