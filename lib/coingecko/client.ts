import "server-only";
import { z } from "zod";
import { type AppConfig, getConfig } from "@/lib/config";
import { CoingeckoError } from "./errors";
import { readFixture } from "./fixtures";
import { type CoingeckoRequest, isOnchain, publicRequestUrl, requestUrl } from "./request";
import { HTTP_TOO_MANY_REQUESTS } from "@/lib/http-status";

const API_KEY_HEADER = "x-cg-pro-api-key";

const apiErrorSchema = z.object({ status: z.object({ error_message: z.string() }) });

function redact(text: string, secret: string | undefined): string {
  return secret ? text.split(secret).join("[redacted]") : text;
}

async function describeFailure(response: Response, apiKey: string | undefined): Promise<string> {
  const parsed = apiErrorSchema.safeParse(await response.json().catch(() => undefined));
  return redact(parsed.success ? parsed.data.status.error_message : response.statusText, apiKey);
}

/** Calls the pro API and returns the raw JSON body. Used by the client and by the fixture recorder. */
export async function fetchLive(request: CoingeckoRequest, config: AppConfig): Promise<unknown> {
  const apiKey = config.coingecko.apiKey;
  if (apiKey === undefined) {
    throw new CoingeckoError("config", request.path, "COINGECKO_API_KEY is not set");
  }
  return fetchJson(request, requestUrl(config.coingecko.proBaseUrl, request), config, apiKey);
}

/**
 * The keyless APIs: GeckoTerminal for the onchain endpoints (same payloads as the pro ones), Coingecko's public API for
 * the rest (the name of a listed coin). Only the fixture recorder calls it.
 */
export function fetchPublic(request: CoingeckoRequest, config: AppConfig): Promise<unknown> {
  const { publicBaseUrl, publicApiBaseUrl } = config.coingecko;
  const baseUrl = isOnchain(request) ? publicBaseUrl : publicApiBaseUrl;
  return fetchJson(request, publicRequestUrl(baseUrl, request), config, undefined);
}

async function fetchJson(
  request: CoingeckoRequest,
  url: string,
  config: AppConfig,
  apiKey: string | undefined,
): Promise<unknown> {
  const timeoutMs = config.coingecko.timeoutMs;
  const headers: Record<string, string> = { accept: "application/json" };
  if (apiKey !== undefined) headers[API_KEY_HEADER] = apiKey;
  let response: Response;
  try {
    response = await fetch(url, {
      headers,
      next: { revalidate: config.coingecko.cacheSeconds },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    throw transportFailure(request, error, timeoutMs);
  }
  if (!response.ok) {
    const kind = response.status === HTTP_TOO_MANY_REQUESTS ? "rate_limit" : "http";
    throw new CoingeckoError(kind, request.path, await describeFailure(response, apiKey), response.status);
  }
  return redactedJson(response, request, apiKey, timeoutMs);
}

function transportFailure(request: CoingeckoRequest, error: unknown, timeoutMs: number): CoingeckoError {
  if (error instanceof DOMException && error.name === "TimeoutError") {
    return new CoingeckoError("timeout", request.path, `no answer within ${timeoutMs} ms`);
  }
  return new CoingeckoError("network", request.path, "the request did not reach Coingecko");
}

async function redactedJson(
  response: Response,
  request: CoingeckoRequest,
  apiKey: string | undefined,
  timeoutMs: number,
): Promise<unknown> {
  let text: string;
  try {
    text = await response.text();
  } catch (error) {
    throw transportFailure(request, error, timeoutMs);
  }
  if (apiKey !== undefined && text.includes(apiKey)) {
    throw new CoingeckoError("http", request.path, "the response echoed the API key and was dropped", response.status);
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new CoingeckoError("schema", request.path, "the response is not JSON", response.status);
  }
}

export function parseResponse<T>(request: CoingeckoRequest, schema: z.ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`);
    throw new CoingeckoError("schema", request.path, fields.slice(0, 5).join("; "));
  }
  return parsed.data;
}

/** Live in normal mode, recorded fixtures in demo mode. Both paths end in the same schema. */
export async function coingeckoGet<T>(
  request: CoingeckoRequest,
  schema: z.ZodType<T>,
  config: AppConfig = getConfig(),
): Promise<T> {
  const body = config.demoMode ? await readFixture(request) : await fetchLive(request, config);
  return parseResponse(request, schema, body);
}
