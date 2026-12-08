import { describe, expect, it, vi } from "vitest";
import { ReportCache } from "./report-cache";
import type { WalletReport } from "./report-schema";

const report = (wallet: string) => ({ wallet }) as WalletReport;
const TTL = 60_000;

describe("ReportCache", () => {
  it("builds once per wallet within the time, and again after it", async () => {
    let now = 0;
    const cache = new ReportCache(TTL, 5, () => now);
    const build = vi.fn(async () => report("w"));
    await cache.get("w", build);
    now = TTL - 1;
    await cache.get("w", build);
    expect(build).toHaveBeenCalledTimes(1);
    now = TTL;
    await cache.get("w", build);
    expect(build).toHaveBeenCalledTimes(2);
  });

  it("gives two requests at the same time one build", async () => {
    const cache = new ReportCache(TTL, 5);
    const build = vi.fn(async () => report("w"));
    await Promise.all([cache.get("w", build), cache.get("w", build)]);
    expect(build).toHaveBeenCalledTimes(1);
  });

  it("does not keep a failed build", async () => {
    const cache = new ReportCache(TTL, 5);
    await expect(cache.get("w", async () => Promise.reject(new Error("down")))).rejects.toThrowError("down");
    const build = vi.fn(async () => report("w"));
    await cache.get("w", build);
    expect(build).toHaveBeenCalledTimes(1);
  });

  it("drops the oldest wallet when full, and keeps nothing for a time of zero", async () => {
    const cache = new ReportCache(TTL, 2);
    const build = vi.fn(async (wallet: string) => report(wallet));
    for (const wallet of ["a", "b", "c"]) await cache.get(wallet, () => build(wallet));
    await cache.get("b", () => build("b"));
    await cache.get("a", () => build("a"));
    expect(build.mock.calls.map(([wallet]) => wallet)).toEqual(["a", "b", "c", "a"]);

    const off = new ReportCache(0, 2);
    await off.get("a", () => build("a"));
    await off.get("a", () => build("a"));
    expect(build).toHaveBeenCalledTimes(6);
  });
});
