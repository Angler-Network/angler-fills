import { describe, expect, it } from "vitest";
import { pricesEnough } from "./examples";

describe("an example wallet is shown only when its report prices most of its swaps", () => {
  it.each([
    [30, 30, true],
    [27, 30, true],
    [26, 30, false],
    [123, 200, false],
    [0, 0, false],
  ])("%i of %i swaps priced: %s", (pricedSwaps, swaps, shown) => {
    expect(pricesEnough({ pricedSwaps, swaps })).toBe(shown);
  });
});
