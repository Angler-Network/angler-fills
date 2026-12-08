import { describe, expect, it } from "vitest";
import { fitsU64, fractionToPercent, fromBaseUnits, toBaseUnits } from "./base-units";

describe("toBaseUnits", () => {
  it("scales exactly where a float would not", () => {
    expect(toBaseUnits("0.1", 9)).toBe("100000000");
    expect(toBaseUnits("1.005", 6)).toBe("1005000");
    expect(toBaseUnits("123456789.123456789", 9)).toBe("123456789123456789");
  });

  it("rounds down past the token's decimals", () => {
    expect(toBaseUnits("1.2345679", 6)).toBe("1234567");
  });

  it("returns null for text that is not a positive amount", () => {
    for (const text of ["", ".", "0", "0.0", "-1", "abc", "1.2.3", "NaN", "Infinity", "0x1f"])
      expect(toBaseUnits(text, 6)).toBeNull();
  });
});

describe("toBaseUnits exponent", () => {
  it("accepts exponent notation exactly, as parseDecimal does", () => {
    expect(toBaseUnits("1e3", 6)).toBe("1000000000");
  });
});

describe("fitsU64", () => {
  it("accepts the u64 maximum and rejects one more, signs and decimals", () => {
    expect(fitsU64("18446744073709551615")).toBe(true);
    expect(fitsU64("18446744073709551616")).toBe(false);
    for (const text of ["", "-1", "1.5", "1e3", "abc"]) expect(fitsU64(text)).toBe(false);
  });
});

describe("fromBaseUnits", () => {
  it("formats integer base units without float error or exponent", () => {
    expect(fromBaseUnits("597264", 6)).toBe("0.597264");
    expect(fromBaseUnits("1", 9)).toBe("0.000000001");
    expect(fromBaseUnits("18446744073709551615", 9)).toBe("18446744073.709551615");
  });

  it("cuts, never rounds up", () => {
    expect(fromBaseUnits("1999999", 6, 2)).toBe("1.99");
  });
});

describe("fractionToPercent", () => {
  it("turns Jupiter's fraction into percent", () => {
    expect(fractionToPercent("0.000887391013697695640150428")).toBe("0.089");
    expect(fractionToPercent("0")).toBe("0");
    expect(fractionToPercent("0.01", 2)).toBe("1");
  });
});
