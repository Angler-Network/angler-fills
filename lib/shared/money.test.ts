import { describe, expect, it } from "vitest";
import { parseDecimal, parsePositiveDecimal } from "./money";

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
