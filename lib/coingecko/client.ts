import "server-only";
import { z } from "zod";
import { type AppConfig, getConfig } from "@/lib/config/config";
import { CoingeckoError } from "./errors";
import { readFixture } from "./recording/fixtures";
import { recordReadAt } from "./read-time";
import { type CoingeckoRequest, isOnchain, publicRequestUrl, requestUrl } from "./request";
import { takeSiteCall } from "./site-limit";
import { type Fail, httpFailureKind, parseBody, readJsonBody, transportFailure } from "@/lib/provider-read/http";
import { TtlCache } from "@/lib/shared/async/ttl-cache";
import { MS_PER_SECOND } from "@/lib/shared/time";

const API_KEY_HEADER = "x-cg-pro-api-key";

const failure =
  (request: CoingeckoRequest): Fail =>
  (kind, detail, status) =>
    new CoingeckoError(kind, request.path, detail, status);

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

/** The bases of the keyless APIs: GeckoTerminal for the onchain endpoints, Coingecko's public API for the rest. */
export type PublicBaseUrls = { publicBaseUrl: string; publicApiBaseUrl: string };

/**
 * The keyless APIs: GeckoTerminal for the onchain endpoints (same payloads as the pro ones), Coingecko's public API for
 * the rest (the name of a listed coin). Only the fixture recorder calls it, with the bases of its own environment.
 */
export function fetchPublic(request: CoingeckoRequest, urls: PublicBaseUrls, config: AppConfig): Promise<unknown> {
  const baseUrl = isOnchain(request) ? urls.publicBaseUrl : urls.publicApiBaseUrl;
  return fetchJson(request, publicRequestUrl(baseUrl, request), config, undefined);
}

type Answer = { body: unknown; sentAt: Date | null };

/**
 * Answers by url, for `COINGECKO_CACHE_SECONDS`. Not the Next data cache: it serves an expired answer once and refreshes
 * after it, so the first visitor after a pause would see a price hours old. Here an expired answer is never served.
 */
const caches = new WeakMap<AppConfig["coingecko"], TtlCache<Answer>>();

function answersOf(config: AppConfig): TtlCache<Answer> {
  const { coingecko } = config;
  let cache = caches.get(coingecko);
  if (cache === undefined) {
    cache = new TtlCache<Answer>(coingecko.cacheSeconds * MS_PER_SECOND, 0, coingecko.cacheMaxEntries);
    caches.set(coingecko, cache);
  }
  return cache;
}

async function fetchJson(
  request: CoingeckoRequest,
  url: string,
  config: AppConfig,
  apiKey: string | undefined,
): Promise<unknown> {
  const fail = failure(request);
  const answer = await answersOf(config).get(url, () => fetchAnswer(url, config, apiKey, fail));
  if (answer.sentAt !== null) recordReadAt(answer.sentAt);
  return answer.body;
}

async function fetchAnswer(url: string, config: AppConfig, apiKey: string | undefined, fail: Fail): Promise<Answer> {
  const timeoutMs = config.coingecko.timeoutMs;
  const headers: Record<string, string> = { accept: "application/json" };
  if (apiKey !== undefined) headers[API_KEY_HEADER] = apiKey;
  // The keyed calls of the app share one plan, so they share one limit; the keyless recorder has its own pace. Only a call
  // that reaches here is counted: an answer of the cache above never does.
  if (apiKey !== undefined) takeSiteCall(config.coingecko.maxCallsPerMinute, new URL(url).pathname);
  let response: Response;
  try {
    response = await fetch(url, { headers, cache: "no-store", signal: AbortSignal.timeout(timeoutMs) });
  } catch (error) {
    throw transportFailure(error, timeoutMs, "Coingecko", fail);
  }
  if (!response.ok) {
    throw fail(httpFailureKind(response.status), await describeFailure(response, apiKey), response.status);
  }
  const sent = Date.parse(response.headers.get("date") ?? "");
  const body = await readJsonBody(response, apiKey, timeoutMs, "Coingecko", fail);
  return { body, sentAt: Number.isNaN(sent) ? null : new Date(sent) };
}

export function parseResponse<T>(request: CoingeckoRequest, schema: z.ZodType<T>, body: unknown): T {
  return parseBody(schema, body, failure(request));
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
