import { expect, it, vi } from "vitest";
import { TtlCache } from "./ttl-cache";

it("keeps a read for the ttl, and a failed read only for the failure ttl", async () => {
  let time = 0;
  const cache = new TtlCache<string>(60_000, 5_000, 10, () => time);
  const ok = vi.fn(async () => "ok");
  await cache.get("a", ok);
  time = 59_000;
  await cache.get("a", ok);
  expect(ok).toHaveBeenCalledTimes(1);
  time = 61_000;
  await cache.get("a", ok);
  expect(ok).toHaveBeenCalledTimes(2);

  const fail = vi.fn(async () => Promise.reject(new Error("rate limit")));
  await expect(cache.get("b", fail)).rejects.toThrow("rate limit");
  time = 63_000;
  await expect(cache.get("b", fail)).rejects.toThrow("rate limit");
  expect(fail).toHaveBeenCalledTimes(1);
  time = 67_000;
  await expect(cache.get("b", fail)).rejects.toThrow("rate limit");
  expect(fail).toHaveBeenCalledTimes(2);
});
