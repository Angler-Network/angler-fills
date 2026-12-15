import { MS_PER_SECOND } from "@/lib/shared/time";

export type Decision = { allowed: true } | { allowed: false; retryAfterSeconds: number };

export type Limiter = { hit: (key: string, limit: number, nowMs: number) => Decision };

type Window = { startMs: number; count: number };

/**
 * A fixed window per key, in memory. One instance only: a second instance would count on its own.
 * At `maxKeys` the expired windows are dropped first, then the oldest live one, so a flood of new keys cannot grow
 * the memory. The cost: a dropped live key starts a fresh window.
 */
export function createLimiter(windowMs: number, maxKeys: number): Limiter {
  // A window is always re-inserted when it restarts, so the Map's insertion order is the order of the window starts.
  const windows = new Map<string, Window>();

  /** The expired windows are the first entries, because the Map keeps the order of the window starts. */
  function makeRoom(nowMs: number): void {
    for (const [key, window] of windows) {
      if (nowMs - window.startMs < windowMs) break;
      windows.delete(key);
    }
    if (windows.size < maxKeys) return;
    const oldest = windows.keys().next();
    if (!oldest.done) windows.delete(oldest.value);
  }

  return {
    hit(key, limit, nowMs) {
      let window = windows.get(key);
      if (window === undefined || nowMs - window.startMs >= windowMs) {
        windows.delete(key);
        makeRoom(nowMs);
        window = { startMs: nowMs, count: 0 };
        windows.set(key, window);
      }
      window.count += 1;
      if (window.count <= limit) return { allowed: true };
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil((window.startMs + windowMs - nowMs) / MS_PER_SECOND)),
      };
    },
  };
}
