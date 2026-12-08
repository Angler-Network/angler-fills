import { z } from "zod";

const apiErrorSchema = z.object({ error: z.string() });

/** Reads the JSON body of one of our own /api/swap routes. A failed response throws its fixed server text, or `fallback`. */
export async function readApiJson(response: Response, fallback: string): Promise<unknown> {
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = apiErrorSchema.safeParse(body);
    throw new Error(error.success ? error.data.error : fallback);
  }
  return body;
}
