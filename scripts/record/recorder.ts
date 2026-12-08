import type { z } from "zod";
import { fetchLive, parseResponse } from "@/lib/coingecko/client";
import { CoingeckoError } from "@/lib/coingecko/errors";
import { writeFixture } from "@/lib/coingecko/fixtures";
import { type CoingeckoRequest, requestKey } from "@/lib/coingecko/request";
import type { AppConfig } from "@/lib/config";
import { REQUEST_INTERVAL_MS } from "./criteria";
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
  readonly requestCount: () => number;
};

export function createRecorder(config: AppConfig, fixturesDir: string): Recorder {
  const recorded = new Map<string, unknown>();
  let lastCallAt = 0;
  let calls = 0;

  function fetchBody(request: CoingeckoRequest): Promise<unknown> {
    return retryOnRateLimit(async () => {
      const wait = lastCallAt + REQUEST_INTERVAL_MS - Date.now();
      if (wait > 0) await sleep(wait);
      lastCallAt = Date.now();
      calls += 1;
      return fetchLive(request, config);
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
    requestCount: () => calls,
  };
  return recorder;
}
