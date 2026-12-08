import { describe, expect, it } from "vitest";
import { formatBps, formatUsd, parseDecimal, parsePositiveDecimal } from "./money";

describe("parseDecimal", () => {
  it("accepts plain and exponent decimals and rejects everything else", () => {
    expect(parseDecimal("1.5e-7").toFixed()).toBe("0.00000015");
    expect(parseDecimal(" 12 ").toFixed()).toBe("12");
    for (const bad of ["", "NaN", "Infinity", "0x1f", "1,5", "1e99999"]) {
      expect(() => parseDecimal(bad)).toThrowError();
    }
  });

  it("rejects zero and negative values where an amount is expected", () => {
    expect(() => parsePositiveDecimal("0")).toThrowError();
    expect(() => parsePositiveDecimal("-1")).toThrowError();
  });
});

describe("formatters", () => {
  it("formats USD with grouping and rounds half up without a negative zero", () => {
    expect(formatUsd("1234567.895")).toBe("$1,234,567.90");
    expect(formatUsd("-0.25")).toBe("-$0.25");
    expect(formatUsd("-0.001")).toBe("$0.00");
    expect(formatUsd("0.00075", 4)).toBe("$0.0008");
  });

  it("formats basis points", () => {
    expect(formatBps("25.075")).toBe("25.1 bps");
  });
});
