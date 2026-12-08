import "server-only";
import type { z } from "zod";
import { coingeckoGet } from "@/lib/coingecko/client";
import { type CoingeckoRequest, requestKey } from "@/lib/coingecko/request";
import type { AppConfig } from "@/lib/config";

/** One report sends each distinct Coingecko request once. Swaps in the same pool or minute share their reads. */
export type ReadCache = Map<string, Promise<unknown>>;

/** The key is the whole request, so one key never meets two schemas. */
export function cachedGet<T>(
  cache: ReadCache,
  request: CoingeckoRequest,
  schema: z.ZodType<T>,
  config: AppConfig,
): Promise<T> {
  const key = requestKey(request);
  let pending = cache.get(key);
  if (pending === undefined) {
    pending = coingeckoGet(request, schema, config);
    cache.set(key, pending);
  }
  return pending as Promise<T>;
}
