import { describe, expect, it } from "vitest";
import { mostExpensiveRow, sortRows } from "./sort-rows";
import { sampleReport } from "@/tests/support/report-sample";

describe("sortRows", () => {
  it("puts priced rows first by total cost, a gain last of them, then the rows without a price", () => {
    const sorted = sortRows(sampleReport().rows);
    expect(sorted.map((row) => row.swap.txSignature)).toEqual([
      "sig-thin-sell",
      "sig-small-buy",
      "sig-no-fee",
      "sig-small-buy",
      "sig-gain",
      "sig-no-price",
      "sig-invalid",
    ]);
    expect(sorted.map((row) => row.status)).toEqual([
      "priced",
      "priced",
      "priced",
      "priced",
      "priced",
      "no_market_price",
      "invalid_amount",
    ]);
  });
});

describe("mostExpensiveRow", () => {
  it("is the costliest priced row", () => {
    expect(mostExpensiveRow(sortRows(sampleReport().rows))?.swap.txSignature).toBe("sig-thin-sell");
  });

  it("is none when no swap cost money", () => {
    const rows = sortRows(sampleReport().rows).filter(
      (row) => row.status !== "priced" || row.swap.txSignature === "sig-gain",
    );
    expect(mostExpensiveRow(rows)).toBeNull();
    expect(mostExpensiveRow([])).toBeNull();
  });
});
