import { describe, expect, it } from "vitest";
import { partialSummary } from "./partial";
import { sampleReport } from "@/tests/support/report-sample";

const base = sampleReport();
const withTotals = (totals: Partial<(typeof base)["totals"]>, extra: Partial<typeof base> = {}) => ({
  ...base,
  ...extra,
  totals: { ...base.totals, ...totals },
});

describe("partialSummary", () => {
  it("is null for a whole report", () => {
    expect(partialSummary(base)).toBeNull();
  });

  it("counts the fees read of the transactions, and the swaps left unpriced, in one label", () => {
    const transactions = new Set(base.rows.map((row) => row.swap.txSignature)).size;
    const summary = partialSummary(
      withTotals({
        transactionsNetworkFeeRpcLimited: 2,
        swapsNetworkFeeRpcLimited: 3,
        swapsBudgetExhausted: 4,
        swapsMultiplierNotRead: 1,
      }),
    );
    expect(summary?.label).toBe(`Partial: ${transactions - 2} of ${transactions} fees read, 5 swaps not priced`);
    expect(summary?.reasons).toHaveLength(3);
  });

  it("says the page fills in the total while the server reads, and to load again once it has stopped", () => {
    const limited = { transactionsNetworkFeeRpcLimited: 1, swapsNetworkFeeRpcLimited: 1 };
    expect(partialSummary(withTotals(limited, { feesFilling: true }))?.reasons[0]).toContain(
      "you do not need to reload",
    );
    expect(partialSummary(withTotals(limited, { feesFilling: false }))?.reasons[0]).toContain(
      "Load the report again later",
    );
  });

  it("names a report cut at the trades one report reads", () => {
    const summary = partialSummary({ ...base, counts: { ...base.counts, truncated: true, tradesRead: 200 } });
    expect(summary?.label).toBe("Partial: first 200 trades");
    expect(summary?.reasons).toHaveLength(1);
  });
});
