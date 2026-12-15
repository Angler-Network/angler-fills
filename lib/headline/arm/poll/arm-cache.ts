import "server-only";
import { TtlCache } from "@/lib/shared/async/ttl-cache";
import type { AppConfig } from "@/lib/config/config";
import { SiteLimitError } from "@/lib/coingecko/site-limit";
import type { GuardInputs } from "@/lib/headline/arm/api";
import type { NewsProfile } from "@/lib/headline/schema/profile";
import type { TokenRead } from "../../ingest/read-market";
import { MS_PER_SECOND } from "@/lib/shared/time";

type ArmCaches = {
  tokens: TtlCache<TokenRead | null>;
  guards: TtlCache<GuardInputs>;
  profiles: TtlCache<Omit<NewsProfile, "candidates">>;
};

let shared: ArmCaches | undefined;

/**
 * The reads an armed tab repeats on every poll: the token's pool and coin, and the guard's inputs; and the news profile the rule form shows. Each is kept per token
 * for `COINGECKO_CACHE_SECONDS`, a failed read too, so a rate limit is not answered by a new burst. The token comes from
 * the caller, so the number of entries is bounded.
 */
export function armCaches(config: AppConfig): ArmCaches {
  const ttl = config.coingecko.cacheSeconds * MS_PER_SECOND;
  const { cacheMaxTokens } = config.headline;
  shared ??= {
    tokens: new TtlCache(ttl, ttl, cacheMaxTokens),
    guards: new TtlCache(ttl, ttl, cacheMaxTokens),
    profiles: new TtlCache(ttl, ttl, cacheMaxTokens),
  };
  return shared;
}

/**
 * `cache.get`, except that a refusal by the site-wide limit is not kept: it says nothing about the token, and the next
 * poll must try again. Every other failure stays for the cache's failure time, so a provider's rate limit is not met by a burst.
 */
export function getUnlessLimited<T>(cache: TtlCache<T>, key: string, build: () => Promise<T>): Promise<T> {
  return dropWhenLimited(cache, key, cache.get(key, build));
}

/** `cache.refresh`, with the same rule: a refusal by the site-wide limit is not kept, and a failed refresh leaves the kept answer. */
export function refreshUnlessLimited<T>(cache: TtlCache<T>, key: string, build: () => Promise<T>): Promise<T> {
  return dropWhenLimited(cache, key, cache.refresh(key, build));
}

function dropWhenLimited<T>(cache: TtlCache<T>, key: string, read: Promise<T>): Promise<T> {
  read.catch((error: unknown) => {
    // Only when the refusal itself is what the cache keeps, never an answer a refresh did not replace.
    if (error instanceof SiteLimitError && cache.peek(key) === read) cache.shorten(key, 0);
  });
  return read;
}
