import { expect, it } from "vitest";
import { sizeToBaseUnits } from "./size";

it.each([
  ["1000", "1", 6, "1000000000"],
  ["1000", "0.9998", 6, "1000200040"],
  ["1000", "2", 6, "500000000"],
  ["1000", null, 6, null],
  ["1000", "0", 6, null],
])("pays %s USD at a price of %s with %i decimals: %s base units, rounded down", (size, price, decimals, expected) => {
  expect(sizeToBaseUnits(size, price, decimals)).toBe(expected);
});
