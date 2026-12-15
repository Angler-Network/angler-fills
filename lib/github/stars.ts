import "server-only";
import { z } from "zod";
import { type AppConfig, getConfig } from "@/lib/config/config";
import { GITHUB_API_BASE_URL, REPOSITORY_SLUG } from "@/lib/shared/links";
import { MS_PER_SECOND } from "@/lib/shared/time";
import { TtlCache } from "@/lib/shared/async/ttl-cache";

const repositorySchema = z.object({ stargazers_count: z.number().int().nonnegative() });

/** A failed read is not asked again for this long: GitHub allows 60 unauthenticated reads an hour per address. */
const FAILURE_RETRY_MS = 5 * 60 * MS_PER_SECOND;
const KEPT_COUNTS = 1;

let kept: TtlCache<number> | undefined;

async function fetchStars(config: Pick<AppConfig, "upstreamTimeoutMs">): Promise<number> {
  const response = await fetch(`${GITHUB_API_BASE_URL}/repos/${REPOSITORY_SLUG}`, {
    headers: { accept: "application/vnd.github+json" },
    cache: "no-store",
    signal: AbortSignal.timeout(config.upstreamTimeoutMs),
  });
  if (!response.ok) throw new Error(`GitHub answered HTTP ${response.status}`);
  return repositorySchema.parse(await response.json()).stargazers_count;
}

/**
 * The repository's star count from GitHub's public API, without a token, kept for `GITHUB_STARS_CACHE_SECONDS`. Null
 * when it cannot be read (rate limited, offline, an answer of another shape) and in demo mode: the button then shows no
 * number, never a 0.
 */
export async function readRepoStars(config: AppConfig = getConfig()): Promise<number | null> {
  // Demo mode calls no outside service, and 0 seconds turns the read off: the button shows the mark alone.
  if (config.demoMode || config.githubStarsCacheSeconds === 0) return null;
  kept ??= new TtlCache<number>(config.githubStarsCacheSeconds * MS_PER_SECOND, FAILURE_RETRY_MS, KEPT_COUNTS);
  try {
    return await kept.get("stars", () => fetchStars(config));
  } catch {
    return null;
  }
}
