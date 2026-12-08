type Entry<T> = { expiresAt: number; value: Promise<T> };

/**
 * Reads by key, in memory, so a second card on the same token does not repeat the fan-out to Coingecko and Angler.
 * A read still pending is stored too, so two requests at once share one. A failed read is kept for `failureTtlMs`
 * (0 drops it at once), so a rate limit is not answered by a new burst of calls on every request.
 * When full, the oldest entry goes first.
 */
export class TtlCache<T> {
  private readonly entries = new Map<string, Entry<T>>();

  constructor(
    private readonly ttlMs: number,
    private readonly failureTtlMs: number,
    private readonly maxEntries: number,
    private readonly now: () => number = Date.now,
  ) {}

  delete(key: string): void {
    this.entries.delete(key);
  }

  get(key: string, build: () => Promise<T>): Promise<T> {
    const found = this.entries.get(key);
    if (found !== undefined && found.expiresAt > this.now()) return found.value;
    this.entries.delete(key);
    const value = build();
    value.catch(() => {
      const entry = this.entries.get(key);
      if (entry?.value !== value) return;
      if (this.failureTtlMs > 0) entry.expiresAt = this.now() + this.failureTtlMs;
      else this.entries.delete(key);
    });
    if (this.entries.size >= this.maxEntries) this.entries.delete(this.entries.keys().next().value as string);
    this.entries.set(key, { expiresAt: this.now() + this.ttlMs, value });
    return value;
  }
}
