import "server-only";
import { readRecordedManifest } from "@/lib/coingecko/manifest";
import { type AppConfig, getConfig } from "@/lib/config";
import type { Gauge } from "./api";
import { computeGauge } from "./compute";
import { liveReads } from "./reads";
import { SampleCache } from "./sample-cache";

const MS_PER_DAY = 86_400_000;
const MS_PER_MINUTE = 60_000;

let shared: SampleCache | undefined;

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
  shared ??= new SampleCache(config.gauge.cacheMinutes * MS_PER_MINUTE);
  if (!config.demoMode) {
    const window = { from: new Date(now.getTime() - config.gauge.lookbackDays * MS_PER_DAY), to: now };
    return computeGauge(token, { config, reads: liveReads(config), now, window, cache: shared });
  }
  const manifest = await readRecordedManifest();
  if (manifest.gauge === null) {
    return { status: "news_unavailable", asOf: manifest.recordedAt, reason: "no_news_recording" };
  }
  const window = { from: new Date(manifest.gauge.window.from), to: new Date(manifest.gauge.window.to) };
  return computeGauge(token, { config, reads: liveReads(config), now: window.to, window, cache: shared });
}
