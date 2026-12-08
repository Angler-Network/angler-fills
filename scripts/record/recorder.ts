import type { z } from "zod";
import { fetchLive, parseResponse } from "@/lib/coingecko/client";
import { CoingeckoError } from "@/lib/coingecko/errors";
import { writeFixture } from "@/lib/coingecko/fixtures";
import { type CoingeckoRequest, requestKey } from "@/lib/coingecko/request";
import type { AppConfig } from "@/lib/config";
import { RATE_LIMIT_RETRIES, RATE_LIMIT_WAIT_MS, REQUEST_INTERVAL_MS } from "./criteria";

const HTTP_TOO_MANY_REQUESTS = 429;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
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

  async function fetchBody(request: CoingeckoRequest): Promise<unknown> {
    for (let attempt = 0; ; attempt += 1) {
      const wait = lastCallAt + REQUEST_INTERVAL_MS - Date.now();
      if (wait > 0) await sleep(wait);
      lastCallAt = Date.now();
      calls += 1;
      try {
        return await fetchLive(request, config);
      } catch (error) {
        const tooMany = error instanceof CoingeckoError && error.status === HTTP_TOO_MANY_REQUESTS;
        if (!tooMany || attempt >= RATE_LIMIT_RETRIES) throw error;
        await sleep(RATE_LIMIT_WAIT_MS * (attempt + 1));
      }
    }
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
