import { describe, expect, it, vi } from "vitest";
import { mapLimit } from "./map-limit";

describe("mapLimit", () => {
  it("keeps the input order and never runs more than the limit at once", async () => {
    let running = 0;
    let peak = 0;
    const result = await mapLimit([30, 5, 20, 1], 2, async (ms) => {
      running++;
      peak = Math.max(peak, running);
      await new Promise((resolve) => setTimeout(resolve, ms));
      running--;
      return ms * 2;
    });
    expect(result).toEqual([60, 10, 40, 2]);
    expect(peak).toBe(2);
  });

  it("starts no new item after the first failure", async () => {
    const run = vi.fn(async (item: number) => {
      if (item === 1) throw new Error("rate limited");
      return item;
    });
    await expect(mapLimit([0, 1, 2, 3, 4, 5, 6, 7], 2, run)).rejects.toThrowError("rate limited");
    expect(run.mock.calls.length).toBeLessThan(8);
    expect(run).not.toHaveBeenCalledWith(7, 7);
  });

  it("returns an empty list for no items", async () => {
    await expect(mapLimit([], 3, async () => 1)).resolves.toEqual([]);
  });
});
