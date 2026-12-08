import { describe, expect, it } from "vitest";
import {
  formatBps,
  formatDecimal,
  formatPercent,
  formatUsd,
  formatUsdPrice,
  parseDecimal,
  parsePositiveDecimal,
} from "./money";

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

  it("keeps significant digits for amounts and prices and never cuts the integer part", () => {
    expect(formatDecimal("123456789.987")).toBe("123456790");
    expect(formatDecimal("142.30")).toBe("142.3");
    expect(formatDecimal("0.0000123456789")).toBe("0.0000123457");
    expect(formatDecimal("-0.5")).toBe("-0.5");
    expect(formatDecimal("0.000")).toBe("0");
    expect(formatUsdPrice("0.00001234")).toBe("$0.00001234");
    expect(formatUsdPrice("199.5")).toBe("$199.5");
    expect(formatPercent("0.02")).toBe("2%");
    expect(formatPercent("0.0123456")).toBe("1.23%");
    expect(formatPercent("0.0099999")).toBe("0.999%");
    expect(formatPercent("0.01")).toBe("1%");
  });
});
