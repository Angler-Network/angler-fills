import "server-only";
import type { AppConfig } from "@/lib/config";
import type { Provenance } from "@/lib/provenance";
import { readRecordedManifest } from "./manifest";

/** When the data was read. In demo mode: when the fixtures were recorded. */
export async function readTime(config: AppConfig, now: Date): Promise<string> {
  if (!config.demoMode) return now.toISOString();
  return (await readRecordedManifest()).recordedAt;
}

type Source = { source: string; endpoint: string };

/** The provenance of a Coingecko read made now. */
export async function coingeckoProvenance(
  config: AppConfig,
  { source, endpoint }: Source,
  now: Date,
): Promise<Provenance> {
  return {
    source,
    endpoint,
    readAt: await readTime(config, now),
    mode: config.demoMode ? "demo" : "live",
    cacheSeconds: config.demoMode ? null : config.coingecko.cacheSeconds,
  };
}
