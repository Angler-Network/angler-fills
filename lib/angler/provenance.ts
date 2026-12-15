import "server-only";
import type { AppConfig } from "@/lib/config/config";
import type { Provenance } from "@/lib/shared/provenance";

/** The provenance of Angler news read at `readAt`: now in live mode, the time of the recording in demo mode. */
export function anglerProvenance(config: AppConfig, readAt: Date): Provenance {
  return {
    source: "news /v1/news",
    endpoint: "/v1/news",
    readAt: readAt.toISOString(),
    mode: config.demoMode ? "demo" : "live",
    cacheSeconds: null,
  };
}
