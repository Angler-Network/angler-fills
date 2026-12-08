import { describe, expect, it } from "vitest";
import { formatTokenPrice, formatUsdCompact } from "./format";

describe("formatUsdCompact", () => {
  it.each([
    ["1234567.89", "$1.23M"],
    ["2500000000", "$2.50B"],
    ["45678", "$45.68K"],
    ["999.994", "$999.99"],
    ["0", "$0.00"],
  ])("formats %s as %s", (value, expected) => {
    expect(formatUsdCompact(value)).toBe(expected);
  });

  it("says n/a when Coingecko sent no value", () => {
    expect(formatUsdCompact(null)).toBe("n/a");
  });
});

describe("formatTokenPrice", () => {
  it.each([
    ["3521.456", "$3,521.46"],
    ["0.4567891", "$0.4568"],
    ["0.00000123456", "$0.000001235"],
    ["1e-7", "$0.0000001"],
  ])("formats %s as %s", (value, expected) => {
    expect(formatTokenPrice(value)).toBe(expected);
  });
});
