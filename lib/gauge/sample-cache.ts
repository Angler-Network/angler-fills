import type { SampleItem } from "./types";

/** Samples kept at most, whatever the settings: a safety bound on memory, not a product setting. */
const MAX_CACHED_SAMPLES = 200;

/** The past items one computation priced, and how many candle calls it made. */
export type Sample = { items: SampleItem[]; candleCalls: number };

type Entry = { expiresAt: number; sample: Promise<Sample> };

/**
 * Samples by key, in memory, so a second card on the same token does not repeat the fan-out to Coingecko and Angler.
 * A sample pending is stored too, so two requests at once share one build. A failed build is not kept.
 * When full, the oldest goes first.
 */
export class SampleCache {
  private readonly entries = new Map<string, Entry>();

  constructor(
    private readonly ttlMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  get(key: string, build: () => Promise<Sample>): Promise<Sample> {
    const found = this.entries.get(key);
    if (found !== undefined && found.expiresAt > this.now()) return found.sample;
    this.entries.delete(key);
    const sample = build();
    sample.catch(() => {
      if (this.entries.get(key)?.sample === sample) this.entries.delete(key);
    });
    if (this.entries.size >= MAX_CACHED_SAMPLES) this.entries.delete(this.entries.keys().next().value as string);
    this.entries.set(key, { expiresAt: this.now() + this.ttlMs, sample });
    return sample;
  }
}
