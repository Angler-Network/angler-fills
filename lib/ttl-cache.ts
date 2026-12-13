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

  /** The value kept for `key` that has not expired, without starting a read. */
  peek(key: string): Promise<T> | undefined {
    const found = this.entries.get(key);
    return found !== undefined && found.expiresAt > this.now() ? found.value : undefined;
  }

  /** Lets the entry live at most `ttlMs` more from now (0 drops it). A longer life is not given. */
  shorten(key: string, ttlMs: number): void {
    const entry = this.entries.get(key);
    if (entry === undefined) return;
    if (ttlMs <= 0) this.entries.delete(key);
    else entry.expiresAt = Math.min(entry.expiresAt, this.now() + ttlMs);
  }

  /** Keeps `value` for `key` for a whole life from now, in place of what was there: a read that got better, or one that is still being improved. */
  replace(key: string, value: T): void {
    this.entries.set(key, { expiresAt: this.now() + this.ttlMs, value: Promise.resolve(value) });
  }

  /**
   * Reads `key` again while the kept answer is still served, and keeps the new one for a whole life in its place; a failed
   * read leaves the kept answer. With nothing kept it is `get`, so a request meanwhile shares the read.
   */
  refresh(key: string, build: () => Promise<T>): Promise<T> {
    if (this.peek(key) === undefined) return this.get(key, build);
    return build().then((fresh) => {
      this.replace(key, fresh);
      return fresh;
    });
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
