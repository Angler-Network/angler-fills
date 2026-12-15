import "server-only";
import type { AppConfig } from "@/lib/config/config";
import type { Provenance } from "@/lib/shared/provenance";
import { readRecordedManifest } from "./recording/manifest";

/**
 * When the data was read. Live: when Coingecko produced it (`upstreamReadAt`, see `collectReadTime`), or `now` when the
 * answer carries no time. In demo mode: when the fixtures were recorded.
 */
export async function readTime(config: AppConfig, now: Date, upstreamReadAt: Date | null = null): Promise<string> {
  if (!config.demoMode) return (upstreamReadAt ?? now).toISOString();
  return (await readRecordedManifest()).recordedAt;
}

type Source = { source: string; endpoint: string };

/** The provenance of a Coingecko read: `readAt` is the oldest upstream time when the reads were collected, else now. `newestReadAt` is the newest. */
export async function coingeckoProvenance(
  config: AppConfig,
  { source, endpoint }: Source,
  now: Date,
  upstreamReadAt: Date | null = null,
  newestReadAt: Date | null = null,
): Promise<Provenance> {
  return {
    source,
    endpoint,
    readAt: await readTime(config, now, upstreamReadAt),
    ...(!config.demoMode && newestReadAt !== null ? { newestReadAt: newestReadAt.toISOString() } : {}),
    ...(!config.demoMode ? { servedAt: now.toISOString() } : {}),
    mode: config.demoMode ? "demo" : "live",
    cacheSeconds: config.demoMode ? null : config.coingecko.cacheSeconds,
  };
}
