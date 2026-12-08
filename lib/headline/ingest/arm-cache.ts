import "server-only";
import { TtlCache } from "@/lib/gauge/ttl-cache";
import type { AppConfig } from "@/lib/config";
import type { GuardInputs } from "@/lib/headline/arm/api";
import type { TokenRead } from "./read-market";
import { MS_PER_SECOND } from "@/lib/time";

type ArmCaches = { tokens: TtlCache<TokenRead | null>; guards: TtlCache<GuardInputs> };

let shared: ArmCaches | undefined;

/**
 * The reads an armed tab repeats on every poll: the token's pool and coin, and the guard's inputs. Each is kept per token
 * for `COINGECKO_CACHE_SECONDS`, a failed read too, so a rate limit is not answered by a new burst. The token comes from
 * the caller, so the number of entries is bounded.
 */
export function armCaches(config: AppConfig): ArmCaches {
  const ttl = config.coingecko.cacheSeconds * MS_PER_SECOND;
  const { cacheMaxTokens } = config.headline;
  shared ??= { tokens: new TtlCache(ttl, ttl, cacheMaxTokens), guards: new TtlCache(ttl, ttl, cacheMaxTokens) };
  return shared;
}
