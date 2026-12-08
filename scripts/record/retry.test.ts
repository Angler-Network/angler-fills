import { afterEach, describe, expect, it, vi } from "vitest";
import { RATE_LIMIT_RETRIES } from "./criteria";
import { retryOnRateLimit } from "./retry";

class Limited extends Error {}
const isLimited = (error: unknown) => error instanceof Limited;

afterEach(() => vi.useRealTimers());

describe("retryOnRateLimit", () => {
  it("retries a rate limit and returns the later answer", async () => {
    vi.useFakeTimers();
    const run = vi.fn().mockRejectedValueOnce(new Limited()).mockResolvedValue("ok");
    const result = retryOnRateLimit(run, isLimited);
    await vi.runAllTimersAsync();
    await expect(result).resolves.toBe("ok");
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("gives up after the configured retries", async () => {
    vi.useFakeTimers();
    const run = vi.fn().mockRejectedValue(new Limited());
    const result = retryOnRateLimit(run, isLimited).catch((error: unknown) => error);
    await vi.runAllTimersAsync();
    expect(await result).toBeInstanceOf(Limited);
    expect(run).toHaveBeenCalledTimes(RATE_LIMIT_RETRIES + 1);
  });

  it("does not retry another error", async () => {
    const run = vi.fn().mockRejectedValue(new Error("boom"));
    await expect(retryOnRateLimit(run, isLimited)).rejects.toThrowError("boom");
    expect(run).toHaveBeenCalledTimes(1);
  });
});
