import { describe, expect, it } from "vitest";
import { exactValues, marketRatio } from "./exact-values";
import { ruleLabel } from "../../report/view/swaps/labels";
import type { PricedRow } from "../../report/view/swaps/row-types";
import { sampleReport } from "@/tests/support/report-sample";

function pricedRow(signature: string): PricedRow {
  const row = sampleReport().rows.find((candidate) => candidate.swap.txSignature === signature);
  if (row?.status !== "priced") throw new Error(`${signature} is not a priced sample row`);
  return row;
}

describe("exactValues", () => {
  it("puts the fill price and the market price in one unit, so they compare", () => {
    const row = pricedRow("sig-thin-sell");
    expect(row.fillPrice.startsWith("0.00512820512")).toBe(true);
    expect(marketRatio(row)).toBe("0.005");
  });

  it("lists the exact strings of the row, and skips what the row does not have", () => {
    const labels = exactValues(pricedRow("sig-gain")).map((entry) => entry.label);
    expect(labels).toContain("Total cost");
    expect(labels).toContain("SOL price");
    expect(labels).not.toContain("Share of the pool");
    expect(exactValues(pricedRow("sig-no-fee")).map((entry) => entry.label)).not.toContain("Network fee");
  });
});

describe("ruleLabel", () => {
  const swapMinute = Date.UTC(2026, 11, 8, 12, 0, 0) / 1000;

  it("says whether a nearest candle gave its close or its open", () => {
    const base = { price: "1", rule: "nearest" as const, ageSeconds: 60 };
    expect(ruleLabel({ ...base, candleTimestamp: swapMinute - 120 }, swapMinute + 30)).toBe("Nearest candle, close");
    expect(ruleLabel({ ...base, candleTimestamp: swapMinute + 60 }, swapMinute + 30)).toBe("Nearest candle, open");
  });

  it("names the other rules", () => {
    expect(
      ruleLabel({ price: "1", rule: "prev_close", candleTimestamp: swapMinute - 60, ageSeconds: 0 }, swapMinute),
    ).toBe("Previous minute close");
  });
});
