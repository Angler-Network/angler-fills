import type { z } from "zod";
import { fetchLive, fetchPublic, parseResponse, type PublicBaseUrls } from "@/lib/coingecko/client";
import { CoingeckoError } from "@/lib/coingecko/errors";
import { writeFixture } from "@/lib/coingecko/recording/fixtures";
import type { RecordingSource } from "@/lib/coingecko/recording/manifest";
import { type CoingeckoRequest, requestKey } from "@/lib/coingecko/request";
import type { AppConfig } from "@/lib/config/config";
import { PUBLIC_REQUEST_INTERVAL_MS, REQUEST_INTERVAL_MS } from "./criteria";
import { retryOnRateLimit, sleep } from "./retry";

function isRateLimited(error: unknown): boolean {
  return error instanceof CoingeckoError && error.kind === "rate_limit";
}

export type Recorder = {
  /** Calls the live API and validates the answer. Writes nothing. */
  fetch<T>(request: CoingeckoRequest, schema: z.ZodType<T>): Promise<{ data: T; body: unknown }>;
  save(request: CoingeckoRequest, body: unknown): Promise<void>;
  /** fetch + save, once per distinct request. */
  record<T>(request: CoingeckoRequest, schema: z.ZodType<T>): Promise<T>;
  /** The pro API with a key, the keyless GeckoTerminal API without one. */
  readonly source: RecordingSource;
  readonly requestCount: () => number;
};

export function createRecorder(config: AppConfig, publicUrls: PublicBaseUrls, fixturesDir: string): Recorder {
  const keyless = config.coingecko.apiKey === undefined;
  const intervalMs = keyless ? PUBLIC_REQUEST_INTERVAL_MS : REQUEST_INTERVAL_MS;
  const recorded = new Map<string, unknown>();
  let lastCallAt = 0;
  let calls = 0;

  function fetchBody(request: CoingeckoRequest): Promise<unknown> {
    return retryOnRateLimit(async () => {
      const wait = lastCallAt + intervalMs - Date.now();
      if (wait > 0) await sleep(wait);
      lastCallAt = Date.now();
      calls += 1;
      return keyless ? fetchPublic(request, publicUrls, config) : fetchLive(request, config);
    }, isRateLimited);
  }

  const recorder: Recorder = {
    async fetch(request, schema) {
      const body = await fetchBody(request);
      return { data: parseResponse(request, schema, body), body };
    },
    async save(request, body) {
      await writeFixture(request, body, fixturesDir);
    },
    async record<T>(request: CoingeckoRequest, schema: z.ZodType<T>): Promise<T> {
      const key = requestKey(request);
      if (recorded.has(key)) return recorded.get(key) as T;
      const { data, body } = await recorder.fetch(request, schema);
      await recorder.save(request, body);
      recorded.set(key, data);
      return data;
    },
    source: keyless ? "geckoterminal-public" : "coingecko-pro",
    requestCount: () => calls,
  };
  return recorder;
}
