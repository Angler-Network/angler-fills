import { z } from "zod";

const apiErrorSchema = z.object({ error: z.string() });

/** The text a failed answer carries. Undefined when the body has none. */
type ErrorReader = (body: unknown) => string | undefined;

const fixedServerText: ErrorReader = (body) => {
  const error = apiErrorSchema.safeParse(body);
  return error.success ? error.data.error : undefined;
};

/** Reads the JSON body of one of our own /api routes. A failed response throws its fixed server text, or `fallback`. */
export async function readApiJson(
  response: Response,
  fallback: string,
  readError: ErrorReader = fixedServerText,
): Promise<unknown> {
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new Error(readError(body) ?? fallback);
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
  const parsed = schema.safeParse(await readApiJson(await fetch(url, { signal }), failed, readError));
  if (!parsed.success) throw new Error(unreadable);
  return parsed.data;
}
