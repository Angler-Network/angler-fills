import "server-only";
import type { z } from "zod";
import { coingeckoGet } from "@/lib/coingecko/client";
import { CALL_BUDGET_REACHED, CoingeckoError } from "@/lib/coingecko/errors";
import { type CoingeckoRequest, requestKey } from "@/lib/coingecko/request";
import type { AppConfig } from "@/lib/config/config";

/**
 * What one report has read. Each distinct Coingecko request is sent once, so swaps in the same pool or minute share
 * their reads, and the sent requests are counted: past `maxCalls` no request goes out (`CALL_BUDGET_REACHED`).
 */
export type ReadCache = {
  entries: Map<string, Promise<unknown>>;
  /** Keys of the entries that failed: a second try of the same report sends them again, and counts them again. */
  failed: Set<string>;
  calls: number;
  maxCalls: number;
};

export function createReadCache(maxCalls: number): ReadCache {
  return { entries: new Map(), failed: new Set(), calls: 0, maxCalls };
}

/** Drops the failed reads, so a second try sends them again. The calls already counted stay counted: both tries share one budget. */
export function forgetFailedReads(cache: ReadCache): void {
  for (const key of cache.failed) cache.entries.delete(key);
  cache.failed.clear();
}

export function isBudgetReached(error: unknown): boolean {
  return error instanceof CoingeckoError && error.kind === "budget";
}

/** The key is the whole request, so one key never meets two schemas. */
export function cachedGet<T>(
  cache: ReadCache,
  request: CoingeckoRequest,
  schema: z.ZodType<T>,
  config: AppConfig,
): Promise<T> {
  const key = requestKey(request);
  let pending = cache.entries.get(key);
  if (pending === undefined) {
    if (cache.calls >= cache.maxCalls) {
      return Promise.reject(new CoingeckoError("budget", request.path, CALL_BUDGET_REACHED));
    }
    cache.calls += 1;
    pending = coingeckoGet(request, schema, config);
    pending.catch(() => cache.failed.add(key));
    cache.entries.set(key, pending);
  }
  return pending as Promise<T>;
}
