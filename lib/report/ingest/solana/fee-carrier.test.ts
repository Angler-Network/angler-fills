import { describe, expect, it } from "vitest";
import { computeSwapCost } from "../../../shared/market/swap-cost";
import { afterIdle, marketData, PARAMS, swap } from "@/tests/support/report-helpers";
import { computeTotals } from "../../math/totals";
import { assignFeeCarriers } from "./fee-carrier";

const QUOTES = { quoteAssets: new Set<string>(), excludedAnomalous: 0 };

function price(swaps: ReturnType<typeof swap>[], market: ReturnType<typeof marketData>[]) {
  const first = swaps.map((s, i) => computeSwapCost(s, market[i] ?? marketData(), PARAMS));
  return assignFeeCarriers(first, market, PARAMS);
}

describe("assignFeeCarriers", () => {
  it.each([
    { name: "no market price", first: marketData({ soldCandles: [] }), status: "no_market_price" },
    {
      name: "an unreliable market price",
      first: marketData(afterIdle(20)),
      status: "unreliable_market_price",
    },
  ])("moves the fee to the first priced swap when the first swap of the transaction has $name", ({ first, status }) => {
    const rows = price([swap({ txSignature: "tx" }), swap({ txSignature: "tx" })], [first, marketData()]);
    expect(rows[0]?.status).toBe(status);
    const carrier = rows[1];
    expect(carrier?.status === "priced" && carrier.networkFee).toMatchObject({ status: "priced", lamports: "5000" });
    expect(computeTotals(rows, QUOTES).overall.networkFee).toBe("0.00075");
  });

  it("keeps the fee on the first priced swap and marks the later ones", () => {
    const rows = price([swap({ txSignature: "tx" }), swap({ txSignature: "tx" })], [marketData(), marketData()]);
    const [a, b] = rows;
    expect(a?.status === "priced" && a.networkFee.status).toBe("priced");
    expect(b?.status === "priced" && b.networkFee).toEqual({ status: "counted_on_another_swap", lamports: "5000" });
    expect(computeTotals(rows, QUOTES).overall.networkFee).toBe("0.00075");
  });

  it("leaves the fee out of the totals when every swap of the transaction is unreliable, and counts it apart", () => {
    const rows = price(
      [swap({ txSignature: "tx" }), swap({ txSignature: "tx" })],
      [marketData(afterIdle(20)), marketData(afterIdle(20))],
    );
    expect(rows.map((row) => row.status)).toEqual(["unreliable_market_price", "unreliable_market_price"]);
    const totals = computeTotals(rows, QUOTES);
    expect(totals.overall.networkFee).toBe("0");
    expect(totals.unreliableNetworkFee).toBe("0.00075");
  });

  it("drops no fee for single swaps and leaves a transaction without a priced swap as it is", () => {
    const single = price([swap({ txSignature: "one" })], [marketData()]);
    expect(computeTotals(single, QUOTES).overall.networkFee).toBe("0.00075");
    const none = price(
      [swap({ txSignature: "tx" }), swap({ txSignature: "tx" })],
      [marketData({ soldCandles: [] }), marketData({ soldCandles: [] })],
    );
    expect(none.map((row) => row.status)).toEqual(["no_market_price", "no_market_price"]);
  });
});
