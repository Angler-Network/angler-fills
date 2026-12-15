import type { z } from "zod";
import { HTTP_TOO_MANY_REQUESTS } from "@/lib/shared/http-status";

type FailureKind = "http" | "rate_limit" | "timeout" | "network" | "schema";

/** Builds the error of one provider, so `AnglerError` and `CoingeckoError` keep their own classes. */
export type Fail = (kind: FailureKind, detail: string, status?: number) => Error;

const MAX_ISSUES_SHOWN = 5;

export function httpFailureKind(status: number): "rate_limit" | "http" {
  return status === HTTP_TOO_MANY_REQUESTS ? "rate_limit" : "http";
}

export function transportFailure(error: unknown, timeoutMs: number, provider: string, fail: Fail): Error {
  if (error instanceof DOMException && error.name === "TimeoutError") {
    return fail("timeout", `no answer within ${timeoutMs} ms`);
  }
  return fail("network", `the request did not reach ${provider}`);
}

/** The body as JSON. A body that echoes the API key is dropped before it is parsed. */
export async function readJsonBody(
  response: Response,
  apiKey: string | undefined,
  timeoutMs: number,
  provider: string,
  fail: Fail,
): Promise<unknown> {
  let text: string;
  try {
    text = await response.text();
  } catch (error) {
    throw transportFailure(error, timeoutMs, provider, fail);
  }
  if (apiKey !== undefined && text.includes(apiKey)) {
    throw fail("http", "the response echoed the API key and was dropped", response.status);
  }
  try {
    return JSON.parse(text);
  } catch {
    throw fail("schema", "the response is not JSON", response.status);
  }
}

export function parseBody<T>(schema: z.ZodType<T>, body: unknown, fail: Fail): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`);
    throw fail("schema", fields.slice(0, MAX_ISSUES_SHOWN).join("; "));
  }
  return parsed.data;
}
