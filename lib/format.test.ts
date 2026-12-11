import { describe, expect, it } from "vitest";
import {
  formatExact,
  formatPercent,
  formatRate,
  formatRelativeTime,
  formatTokenAmount,
  formatTokenPrice,
  formatUsd,
  formatUsdCompact,
  formatUsdWhole,
} from "./format";

describe("formatUsd", () => {
  it.each([
    ["151.0532", "$151.05"],
    ["8978.6054", "$8,978.61"],
    ["1000", "$1,000.00"],
    ["1", "$1.00"],
    ["-12.4946", "-$12.49"],
    ["0.17674", "$0.1767"],
    ["0.000018594", "$0.00001859"],
    ["0.5", "$0.50"],
    ["0.99996", "$1.00"],
    ["-0.000001", "-$0.000001"],
    ["0", "$0.00"],
    ["-0", "$0.00"],
  ])("prints %s as %s", (value, expected) => {
    expect(formatUsd(value)).toBe(expected);
  });

  it("rounds whole dollars and compact figures half up", () => {
    expect(formatUsdWhole("26112.5")).toBe("$26,113");
    expect(formatUsdCompact("1234567.89")).toBe("$1.23M");
    expect(formatUsdCompact("45678")).toBe("$45.68K");
    expect(formatUsdCompact("999.994")).toBe("$999.99");
    expect(formatUsdCompact(null)).toBe("n/a");
    expect(formatTokenPrice(null)).toBe("n/a");
  });
});

describe("formatRate", () => {
  it.each([
    ["80", "0.80% (80 bps)"],
    ["31", "0.31% (31 bps)"],
    ["4.4", "0.04% (4.4 bps)"],
    ["151.05", "1.51% (151 bps)"],
    ["1234.4", "12.34% (1234 bps)"],
    ["0", "0.00% (0 bps)"],
    ["-0.3", "0.00% (-0.3 bps)"],
  ])("prints %s bps as %s", (bps, expected) => {
    expect(formatRate(bps)).toBe(expected);
  });
});

describe("formatTokenAmount", () => {
  it.each([
    ["30061838.53183", "Bonk", "30,061,800 Bonk"],
    ["293.43812", "JUP", "293.438 JUP"],
    ["0.0000123456789", undefined, "0.0000123457"],
    ["1234.5", undefined, "1,234.5"],
    ["-0.5", undefined, "-0.5"],
    ["0", "SOL", "0 SOL"],
  ])("prints %s as %s", (value, symbol, expected) => {
    expect(formatTokenAmount(value, symbol)).toBe(expected);
  });
});

describe("formatExact", () => {
  it("keeps twelve significant digits and passes text through", () => {
    expect(formatExact("4640.495664991234567")).toBe("4640.49566499");
    expect(formatExact("0.005128205128205128205")).toBe("0.00512820512821");
    expect(formatExact("1765432100")).toBe("1765432100");
    expect(formatExact("PumpSwap, mint 4k3Dy")).toBe("PumpSwap, mint 4k3Dy");
  });
});

describe("formatPercent", () => {
  it("rounds a share down so a share under a limit never reads as equal to it", () => {
    expect(formatPercent("0.02")).toBe("2%");
    expect(formatPercent("0.0123456")).toBe("1.23%");
    expect(formatPercent("0.0099999")).toBe("0.999%");
  });
});

describe("formatRelativeTime", () => {
  it.each([
    [-5, "0 s ago"],
    [59, "59 s ago"],
    [60, "1 min ago"],
    [3599, "59 min ago"],
    [3600, "1 h ago"],
    [86400, "1 d ago"],
  ])("says %i seconds as %s", (seconds, text) => {
    expect(formatRelativeTime(seconds)).toBe(text);
  });
});
