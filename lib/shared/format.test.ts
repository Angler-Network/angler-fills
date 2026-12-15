import { describe, expect, it } from "vitest";
import {
  compactPriceParts,
  compactPriceText,
  formatExact,
  formatDuration,
  formatHitRate,
  formatPercent,
  formatSignedPercent,
  formatRate,
  formatRelativeTime,
  formatTokenAmount,
  formatTokenPrice,
  formatUsd,
  formatUsdCompact,
  formatUsdSize,
  formatUsdWhole,
} from "./format";

describe("formatUsd", () => {
  it.each([
    ["151.0532", "$151.05"],
    ["8978.6054", "$8,978.61"],
    ["1000", "$1,000.00"],
    ["1", "$1.00"],
    ["-12.4946", "−$12.49"],
    ["0.17674", "$0.1767"],
    ["0.000018594", "$0.00001859"],
    ["0.5", "$0.50"],
    ["0.99996", "$1.00"],
    ["-0.000001", "−$0.000001"],
    ["0", "$0.00"],
    ["-0", "$0.00"],
  ])("prints %s as %s", (value, expected) => {
    expect(formatUsd(value)).toBe(expected);
  });

  it("rounds liquidity to whole dollars", () => {
    expect(formatUsdWhole("26112.5")).toBe("$26,113");
  });

  it.each([
    ["1000", "$1,000"],
    ["50", "$50"],
    ["2.5", "$2.50"],
    ["0.4", "$0.40"],
  ])("prints the size %s the user typed as %s", (value, expected) => {
    expect(formatUsdSize(value)).toBe(expected);
  });
});

describe("formatUsdCompact", () => {
  it.each([
    ["1234567.89", "$1.23M"],
    ["45678", "$45.68K"],
    ["2500000000", "$2.50B"],
    ["999.994", "$999.99"],
    ["999994", "$999.99K"],
    ["999999.99", "$1.00M"],
    ["999999999.99", "$1.00B"],
    ["-999999.99", "−$1.00M"],
    ["0", "$0.00"],
  ])("prints %s as %s", (value, expected) => {
    expect(formatUsdCompact(value)).toBe(expected);
  });

  it("says a dash when the provider sent no value", () => {
    expect(formatUsdCompact(null)).toBe("—");
  });
});

describe("formatTokenPrice", () => {
  it.each([
    ["1.0049", "$1.0049"],
    ["1.0051", "$1.0051"],
    ["151.05324", "$151.053"],
    ["0.17674", "$0.17674"],
    ["0.000018594321", "$0.0000185943"],
    ["64321.55", "$64,321.6"],
    ["2", "$2"],
    [null, "—"],
  ])("prints %s as %s", (value, expected) => {
    expect(formatTokenPrice(value)).toBe(expected);
  });
});

describe("formatRate", () => {
  it.each([
    ["80", "0.80% (80 bps)"],
    ["31", "0.31% (31 bps)"],
    ["4.4", "0.04% (4.4 bps)"],
    ["150", "1.50% (150 bps)"],
    ["150.4", "1.50% (150.4 bps)"],
    ["151.05", "1.51% (151.1 bps)"],
    ["1000.4", "10.00% (1000.4 bps)"],
    ["0", "0.00% (0 bps)"],
    ["-0.3", "0.00% (−0.3 bps)"],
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
    ["-0.5", undefined, "−0.5"],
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

describe("formatDuration", () => {
  it("keeps the two largest units", () => {
    expect(formatDuration(42)).toBe("42s");
    expect(formatDuration(14 * 60 + 30)).toBe("14m");
    expect(formatDuration(3 * 3600)).toBe("3h");
  });
});

describe("formatRelativeTime", () => {
  it.each([
    [-5, "0s ago"],
    [59, "59s ago"],
    [60, "1m ago"],
    [3599, "59m ago"],
    [3600, "1h ago"],
    [86400, "1d ago"],
    [11100, "3h 5m ago"],
    [187200, "2d 4h ago"],
  ])("says %i seconds as %s", (seconds, text) => {
    expect(formatRelativeTime(seconds)).toBe(text);
  });
});

describe("formatSignedPercent", () => {
  it.each([
    ["0.2", "+0.20%"],
    ["-4.25", "−4.25%"],
    ["0", "0.00%"],
    ["-0.001", "0.00%"],
    ["1234.5", "+1,234.50%"],
  ])("prints %s as %s", (value, expected) => {
    expect(formatSignedPercent(value)).toBe(expected);
  });
});

describe("formatHitRate", () => {
  it.each([
    [2, 36, "2 of 36 (5.6%)"],
    [1, 8, "1 of 8 (12.5%)"],
    [0, 12, "0 of 12 (0.0%)"],
    [12, 12, "12 of 12 (100.0%)"],
    [513, 1026, "513 of 1,026 (50.0%)"],
    [0, 0, "none"],
  ])("prints %i winners of %i taken as %s", (winners, taken, expected) => {
    expect(formatHitRate(winners, taken)).toBe(expected);
  });
});

describe("compactPriceParts", () => {
  it.each([
    ["1474.25", { lead: "$1,474.25", zeros: null, digits: "" }, "$1,474.25"],
    ["0.20368612", { lead: "$0.2037", zeros: null, digits: "" }, "$0.2037"],
    ["0.000190256", { lead: "$0.0001903", zeros: null, digits: "" }, "$0.0001903"],
    ["0.00000190256", { lead: "$0.0", zeros: 5, digits: "1903" }, "$0.000001903"],
    ["0.0000000123", { lead: "$0.0", zeros: 7, digits: "123" }, "$0.0000000123"],
  ])("draws %s with four significant digits", (value, parts, text) => {
    expect(compactPriceParts(value)).toEqual(parts);
    expect(compactPriceText(value)).toBe(text);
  });
});
