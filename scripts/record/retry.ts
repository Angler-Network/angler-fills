import { RATE_LIMIT_RETRIES, RATE_LIMIT_WAIT_MS } from "./criteria";

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Runs `run` again, with a longer wait each time, while it fails with a rate limit. Any other error ends it. */
export async function retryOnRateLimit<T>(
  run: () => Promise<T>,
  isRateLimited: (error: unknown) => boolean,
): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await run();
    } catch (error) {
      if (!isRateLimited(error) || attempt >= RATE_LIMIT_RETRIES) throw error;
      await sleep(RATE_LIMIT_WAIT_MS * (attempt + 1));
    }
  }
}
