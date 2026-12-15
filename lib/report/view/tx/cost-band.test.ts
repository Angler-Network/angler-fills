import { describe, expect, it } from "vitest";
import { costBand } from "./cost-band";
import type { CostRow } from "../swaps/row-types";

const price = (value: string, low: string, high: string) => ({
  price: value,
  rule: "prev_close" as const,
  candleTimestamp: 1797280500,
  ageSeconds: 0,
  low,
  high,
});

/**
 * The live $3 USDC to JUP swap of 14 December 2026 (Jyz3…RcH2), priced at the 20:35 UTC minute candles of the Orca
 * JUP / USDC pool it went through, with its 21,909-lamport fee ($0.00123761).
 */
const BUY = {
  swap: { sold: { address: "USDC", amount: "3" }, bought: { address: "JUP", amount: "15.613879" } },
  soldBenchmark: price("0.998711415024", "0.9987114150235015", "1.0001877823624827"),
  boughtBenchmark: price("0.190875287155", "0.19082045246828075", "0.19088856376969118"),
  valueIn: "2.996134245072",
  networkFee: { status: "priced", usd: "0.00123761002434" },
} as unknown as CostRow;

describe("costBand", () => {
  it("brackets the reported cost with the candles' low and high", () => {
    const band = costBand(BUY);
    // The report said 57 bps; the minute's range puts it between 56.3 and 74.6.
    expect(Number(band?.lowBps)).toBeCloseTo(56.28, 1);
    expect(Number(band?.highBps)).toBeCloseTo(74.59, 1);
  });

  it("does not reach the cost the swap met: the pool's candles sat about 44 bps off its on-chain price", () => {
    // The buy read +57 bps and the sell back -30.4 bps against these candles; the two legs share an offset of about
    // (57 + 30.4) / 2 = 44 bps, which is the candles' distance from the pool's own price, not movement inside a minute.
    // So the band of one minute cannot cover the ~13 bps a leg really cost.
    const band = costBand(BUY);
    expect(Number(band?.lowBps)).toBeGreaterThan(13.3);
  });

  it("is null for an answer made before the candle range was kept", () => {
    const old = { ...BUY, soldBenchmark: { ...BUY.soldBenchmark, low: undefined, high: undefined } } as CostRow;
    expect(costBand(old)).toBeNull();
  });
});
