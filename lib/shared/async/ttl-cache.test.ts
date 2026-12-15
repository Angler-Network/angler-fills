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

it("gives two reads at the same time one build, and drops a failed read at once when the failure ttl is 0", async () => {
  const cache = new TtlCache<string>(60_000, 0, 10);
  const build = vi.fn(async () => "ok");
  await Promise.all([cache.get("a", build), cache.get("a", build)]);
  expect(build).toHaveBeenCalledTimes(1);

  const fail = vi.fn(async () => Promise.reject(new Error("down")));
  await expect(cache.get("b", fail)).rejects.toThrow("down");
  await expect(cache.get("b", fail)).rejects.toThrow("down");
  expect(fail).toHaveBeenCalledTimes(2);
});

it("drops the oldest entry when full", async () => {
  const cache = new TtlCache<string>(60_000, 0, 2);
  const build = vi.fn(async (key: string) => key);
  for (const key of ["a", "b", "c"]) await cache.get(key, () => build(key));
  await cache.get("b", () => build("b"));
  await cache.get("a", () => build("a"));
  expect(build.mock.calls.map(([key]) => key)).toEqual(["a", "b", "c", "a"]);
});

it("serves the kept answer while a refresh reads, then the new one for a whole life; a failed refresh keeps the old", async () => {
  let time = 0;
  const cache = new TtlCache<string>(60_000, 0, 10, () => time);
  await cache.refresh("a", async () => "first");
  time = 30_000;
  let finish: (value: string) => void = () => undefined;
  const refreshing = cache.refresh("a", () => new Promise<string>((resolve) => (finish = resolve)));
  const cold = vi.fn(async () => "cold");
  await expect(cache.get("a", cold)).resolves.toBe("first");
  finish("second");
  await refreshing;
  time = 89_000;
  await expect(cache.get("a", cold)).resolves.toBe("second");
  await expect(cache.refresh("a", () => Promise.reject(new Error("down")))).rejects.toThrow("down");
  await expect(cache.get("a", cold)).resolves.toBe("second");
  expect(cold).not.toHaveBeenCalled();
});
