import { describe, expect, it } from "vitest";
import { BusyError } from "@/lib/api/errors/busy-error";
import { createUncachedLimit } from "./uncached-limit";

const MINUTE = 60_000;

describe("createUncachedLimit", () => {
  it("lets the cap through in an hour, then says in minutes when the oldest read leaves the hour", () => {
    let time = 0;
    const admit = createUncachedLimit(2, () => time);
    admit();
    time = 10 * MINUTE;
    admit();
    time = 20 * MINUTE;
    const refused = (() => {
      try {
        admit();
      } catch (error) {
        return error;
      }
    })();
    expect(refused).toBeInstanceOf(BusyError);
    expect(refused).toMatchObject({ message: "The gauge is busy. Try again in 40 min.", retryAfterSeconds: 2400 });
  });

  it("admits again once an hour has passed since the read that filled the cap", () => {
    let time = 0;
    const admit = createUncachedLimit(1, () => time);
    admit();
    time = 59 * MINUTE;
    expect(() => admit()).toThrow(BusyError);
    time = 60 * MINUTE;
    expect(() => admit()).not.toThrow();
  });
});
