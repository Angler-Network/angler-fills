import "server-only";
import { z } from "zod";
import { type AppConfig, getConfig } from "@/lib/config";
import { CoingeckoError } from "./errors";
import { readFixture } from "./fixtures";
import { type CoingeckoRequest, requestUrl } from "./request";

const API_KEY_HEADER = "x-cg-pro-api-key";

const apiErrorSchema = z.object({ status: z.object({ error_message: z.string() }) });

function redact(text: string, secret: string | undefined): string {
  return secret ? text.split(secret).join("[redacted]") : text;
}

async function describeFailure(response: Response, apiKey: string): Promise<string> {
  const parsed = apiErrorSchema.safeParse(await response.json().catch(() => undefined));
  return redact(parsed.success ? parsed.data.status.error_message : response.statusText, apiKey);
}

/** Calls the pro API and returns the raw JSON body. Used by the client and by the fixture recorder. */
export async function fetchLive(request: CoingeckoRequest, config: AppConfig): Promise<unknown> {
  const apiKey = config.coingecko.apiKey;
  if (apiKey === undefined) {
    throw new CoingeckoError("config", request.path, "COINGECKO_API_KEY is not set");
  }
  let response: Response;
  try {
    response = await fetch(requestUrl(config.coingecko.proBaseUrl, request), {
      headers: { [API_KEY_HEADER]: apiKey, accept: "application/json" },
      next: { revalidate: config.coingecko.cacheSeconds },
    });
  } catch {
    throw new CoingeckoError("network", request.path, "the request did not reach Coingecko");
  }
  if (!response.ok) {
    throw new CoingeckoError("http", request.path, await describeFailure(response, apiKey), response.status);
  }
  return redactedJson(response, request, apiKey);
}

async function redactedJson(response: Response, request: CoingeckoRequest, apiKey: string): Promise<unknown> {
  const text = await response.text();
  if (text.includes(apiKey)) {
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
