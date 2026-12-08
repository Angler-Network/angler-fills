export type Decision = { allowed: true } | { allowed: false; retryAfterSeconds: number };

export type Limiter = { hit: (key: string, limit: number, nowMs: number) => Decision };

type Window = { startMs: number; count: number };

/**
 * A fixed window per key, in memory. One instance only: a second instance would count on its own.
 * At `maxKeys` the key with the oldest window is dropped, so a flood of new keys cannot grow the memory,
 * and the cost is that the dropped key starts a fresh window.
 */
export function createLimiter(windowMs: number, maxKeys: number): Limiter {
  // A window is always re-inserted when it restarts, so the Map's insertion order is the order of the window starts.
  const windows = new Map<string, Window>();

  return {
    hit(key, limit, nowMs) {
      let window = windows.get(key);
      if (window === undefined || nowMs - window.startMs >= windowMs) {
        windows.delete(key);
        if (windows.size >= maxKeys) {
          const oldest = windows.keys().next();
          if (!oldest.done) windows.delete(oldest.value);
        }
        window = { startMs: nowMs, count: 0 };
        windows.set(key, window);
      }
      window.count += 1;
      if (window.count <= limit) return { allowed: true };
      return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((window.startMs + windowMs - nowMs) / 1000)) };
    },
  };
}
