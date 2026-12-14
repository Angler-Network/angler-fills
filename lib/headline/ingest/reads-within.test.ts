import { describe, expect, it } from "vitest";
import { readsWithin } from "./reads-within";

const after = <R>(ms: number, value: R, fail = false) =>
  new Promise<R>((resolve, reject) => setTimeout(() => (fail ? reject(new Error(String(value))) : resolve(value)), ms));

describe("readsWithin", () => {
  it("gives the reads that are in by the wait, in the input order, and lets a slow read finish after it", async () => {
    let slowDone = false;
    const reads: Record<string, () => Promise<string>> = {
      a: () => after(5, "a"),
      slow: () => after(300, "slow").then((value) => ((slowDone = true), value)),
      failed: () => after(5, "failed", true),
      b: () => after(10, "b"),
    };
    const started = Date.now();
    const values = await readsWithin(Object.keys(reads), 4, 60, (key) => (reads[key] as () => Promise<string>)());
    expect(values).toEqual(["a", "b"]);
    expect(Date.now() - started).toBeLessThan(250);
    expect(slowDone).toBe(false);
    await after(320, null);
    expect(slowDone).toBe(true);
  });

  it("answers as soon as every read is in", async () => {
    const started = Date.now();
    expect(await readsWithin([1, 2, 3], 2, 5000, (n) => after(5, n * 2))).toEqual([2, 4, 6]);
    expect(Date.now() - started).toBeLessThan(1000);
  });
});
