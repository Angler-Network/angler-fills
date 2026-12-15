import { describe, expect, it } from "vitest";
import { inBackground } from "./warm-queue";

describe("inBackground", () => {
  it("never runs more tasks at once than its limit, and runs every task", async () => {
    let running = 0;
    let most = 0;
    const done: number[] = [];
    const task = (id: number) => async () => {
      running += 1;
      most = Math.max(most, running);
      await new Promise((resolve) => setTimeout(resolve, 5));
      running -= 1;
      done.push(id);
      return id;
    };
    const results = await Promise.all([1, 2, 3, 4, 5, 6].map((id) => inBackground(2, task(id))));
    expect(most).toBe(2);
    expect(results).toEqual([1, 2, 3, 4, 5, 6]);
    expect(done).toHaveLength(6);
  });

  it("frees its slot when a task fails", async () => {
    await expect(inBackground(1, () => Promise.reject(new Error("read failed")))).rejects.toThrow("read failed");
    await expect(inBackground(1, () => Promise.resolve("next"))).resolves.toBe("next");
  });
});
