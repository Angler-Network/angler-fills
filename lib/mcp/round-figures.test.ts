import { describe, expect, it } from "vitest";
import { roundFigures } from "./round-figures";

describe("roundFigures", () => {
  it("rounds *_bps to 4 and *_usd to 6 decimals, half up, in any depth, and leaves every other field alone", () => {
    const long = "93.5658851082349724355835914122474644613817371268819062066277";
    expect(
      roundFigures({
        cost_bps: long,
        total_cost_usd: "151.4709425156246770497093937",
        hit_rate: "0.0571428571428571428571",
        rows: [{ value_sold_usd: "0.0000005", cost_bps: "0.00005", tx_signature: "5abc", swaps: 28, thin: null }],
        nested: { pool_liquidity_usd: null, median_move_bps: "-0.53865" },
      }),
    ).toEqual({
      cost_bps: "93.5659",
      total_cost_usd: "151.470943",
      hit_rate: "0.0571428571428571428571",
      rows: [{ value_sold_usd: "0.000001", cost_bps: "0.0001", tx_signature: "5abc", swaps: 28, thin: null }],
      nested: { pool_liquidity_usd: null, median_move_bps: "-0.5387" },
    });
  });
});
