import { describe, expect, it } from "vitest";
import { walletReportSchema } from "../ingest/report-schema";
import { mostExpensiveRow, sortRows } from "./sort-rows";
import { sampleReport } from "./test-sample";

describe("report response", () => {
  it("the sample is a valid response of the report route", () => {
    const sample = sampleReport();
    const parsed = walletReportSchema.parse(JSON.parse(JSON.stringify(sample)));
    // The schema drops fields a row does not show, so compare what the page reads.
    expect(parsed.totals).toEqual(sample.totals);
    expect(parsed.rows.map((row) => [row.status, row.swap.txSignature])).toEqual(
      sample.rows.map((row) => [row.status, row.swap.txSignature]),
    );
  });
});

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

  it("does not change its input", () => {
    const rows = sampleReport().rows;
    const first = rows[0];
    sortRows(rows);
    expect(rows[0]).toBe(first);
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
