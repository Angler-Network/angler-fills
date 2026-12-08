import "server-only";
import type { z } from "zod";
import { requestUrl } from "@/lib/coingecko/request";
import { type AppConfig, getConfig } from "@/lib/config";
import { AnglerError } from "./errors";
import { FIXTURES_DIR } from "@/lib/fixtures-dir";
import { readFixture } from "./fixtures";
import type { AnglerRequest } from "./request";
import { HTTP_TOO_MANY_REQUESTS } from "@/lib/http-status";

function transportFailure(request: AnglerRequest, error: unknown, timeoutMs: number): AnglerError {
  if (error instanceof DOMException && error.name === "TimeoutError") {
    return new AnglerError("timeout", request.path, `no answer within ${timeoutMs} ms`);
  }
  return new AnglerError("network", request.path, "the request did not reach Angler");
}

/** Calls the Angler API and returns the raw JSON body. Used by the client and by the fixture recorder. */
export async function fetchLive(request: AnglerRequest, config: AppConfig): Promise<unknown> {
  const { apiKey, baseUrl } = config.angler;
  if (apiKey === undefined) throw new AnglerError("config", request.path, "ANGLER_API_KEY is not set");
  const timeoutMs = config.upstreamTimeoutMs;
  let response: Response;
  try {
    response = await fetch(requestUrl(baseUrl, request), {
      headers: { accept: "application/json", authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    throw transportFailure(request, error, timeoutMs);
  }
  if (!response.ok) {
    const kind = response.status === HTTP_TOO_MANY_REQUESTS ? "rate_limit" : "http";
    throw new AnglerError(kind, request.path, response.statusText, response.status);
  }
  let text: string;
  try {
    text = await response.text();
  } catch (error) {
    throw transportFailure(request, error, timeoutMs);
  }
  if (text.includes(apiKey)) {
    throw new AnglerError("http", request.path, "the response echoed the API key and was dropped", response.status);
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new AnglerError("schema", request.path, "the response is not JSON", response.status);
  }
}

export function parseResponse<T>(request: AnglerRequest, schema: z.ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`);
    throw new AnglerError("schema", request.path, fields.slice(0, 5).join("; "));
  }
  return parsed.data;
}

/** Live in normal mode, recorded fixtures in demo mode. Both paths end in the same schema. */
export async function anglerGet<T>(
  request: AnglerRequest,
  schema: z.ZodType<T>,
  config: AppConfig = getConfig(),
  fixturesDir = FIXTURES_DIR,
): Promise<T> {
  const body = config.demoMode ? await readFixture(request, fixturesDir) : await fetchLive(request, config);
  return parseResponse(request, schema, body);
}
