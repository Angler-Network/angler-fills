import "server-only";
import type { z } from "zod";
import { requestUrl } from "@/lib/coingecko/request";
import { type AppConfig, getConfig } from "@/lib/config/config";
import { AnglerError } from "./errors";
import { FIXTURES_DIR } from "@/lib/config/fixtures-dir";
import { readFixture } from "./fixtures";
import type { AnglerRequest } from "./request";
import { type Fail, httpFailureKind, parseBody, readJsonBody, transportFailure } from "@/lib/provider-read/http";

const failure =
  (request: AnglerRequest): Fail =>
  (kind, detail, status) =>
    new AnglerError(kind, request.path, detail, status);

/** Calls the Angler API and returns the raw JSON body. Used by the client and by the fixture recorder. */
export async function fetchLive(request: AnglerRequest, config: AppConfig): Promise<unknown> {
  const { apiKey, baseUrl } = config.angler;
  if (apiKey === undefined) throw new AnglerError("config", request.path, "ANGLER_API_KEY is not set");
  const timeoutMs = config.upstreamTimeoutMs;
  const fail = failure(request);
  let response: Response;
  try {
    response = await fetch(requestUrl(baseUrl, request), {
      headers: { accept: "application/json", authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    throw transportFailure(error, timeoutMs, "Angler", fail);
  }
  if (!response.ok) throw fail(httpFailureKind(response.status), response.statusText, response.status);
  return readJsonBody(response, apiKey, timeoutMs, "Angler", fail);
}

export function parseResponse<T>(request: AnglerRequest, schema: z.ZodType<T>, body: unknown): T {
  return parseBody(schema, body, failure(request));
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
