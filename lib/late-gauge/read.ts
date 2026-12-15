import "server-only";
import { readRecordedManifest } from "@/lib/coingecko/recording/manifest";
import { type AppConfig, getConfig } from "@/lib/config/config";
import { MS_PER_DAY } from "@/lib/shared/time";
import type { Gauge } from "./api";
import { computeGauge, createGaugeCache, type GaugeCache } from "./compute";
import { createUncachedLimit } from "./uncached-limit";
import { liveReads } from "./reads";

let shared: GaugeCache | undefined;
let admit: (() => void) | undefined;

/**
 * Live: now, and the news of the last `lookbackDays`. Demo mode: the recording's window and its end as "now", because
 * the window is part of the request that names a fixture and an age counted to today would be days. A recording
 * without a gauge is a news failure, so the card says the news is not recorded.
 */
export async function readGauge(
  token: string,
  config: AppConfig = getConfig(),
  now: Date = new Date(),
): Promise<Gauge> {
  shared ??= createGaugeCache(config);
  admit ??= createUncachedLimit(config.gauge.maxUncachedPerHour);
  const reads = liveReads(config);
  if (!config.demoMode) {
    const window = { from: new Date(now.getTime() - config.gauge.lookbackDays * MS_PER_DAY), to: now };
    return computeGauge(token, { config, reads, now, window, recorded: false, cache: shared, admit });
  }
  const manifest = await readRecordedManifest();
  if (manifest.gauge === null) {
    return { status: "news_unavailable", asOf: manifest.recordedAt, reason: "no_news_recording" };
  }
  const window = { from: new Date(manifest.gauge.window.from), to: new Date(manifest.gauge.window.to) };
  return computeGauge(token, { config, reads, now: window.to, window, recorded: true, cache: shared });
}
