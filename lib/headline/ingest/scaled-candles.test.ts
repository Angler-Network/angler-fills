import type { MinuteCandle } from "@/lib/shared/market/candle";
import { describe, expect, it } from "vitest";
import { parseConfig } from "@/lib/config/config";
import { reportEnv } from "@/tests/support/report-env";
import { sampleAddress } from "@/tests/support/solana-samples";
import { backtestCandles } from "./scaled-candles";

const MINT = sampleAddress(1);
const config = parseConfig(reportEnv);
const NOW = 1_800_000_000;
const pool = {
  address: "POOL",
  baseToken: { address: MINT },
  quoteToken: { address: sampleAddress(2) },
  baseTokenPriceUsd: "700",
  quoteTokenPriceUsd: "1",
};
const candle = (timestamp: number, price: string): MinuteCandle => ({
  timestamp,
  open: price,
  high: price,
  low: price,
  close: price,
});
const scaledPricing = (multiplier: string, newMultiplier: string, effective: number) => ({
  rawPriceUsd: "705",
  scaledUi: {
    multiplier,
    newMultiplier,
    newMultiplierEffectiveTimestamp: effective,
    readAt: "2026-12-08T16:00:00.000Z",
  },
});

describe("the backtest's candles of a scaled token", () => {
  it("converts a raw pool into the wallet's unit when the multiplier holds over the whole span", () => {
    const out = backtestCandles(
      pool,
      MINT,
      [candle(NOW, "700"), candle(NOW + 60, "770")],
      scaledPricing("7", "7", 0),
      config,
      NOW,
    );
    expect(out.candles.map((c) => Number(c.open))).toEqual([100, 110]);
    expect(out.scaledUi?.unit).toBe("converted");
  });

  it("leaves the candles as Coingecko has them when the multiplier changes inside the span, and says so", () => {
    const candles = [candle(NOW, "700"), candle(NOW + 60, "700")];
    const out = backtestCandles(pool, MINT, candles, scaledPricing("7", "8", NOW + 30), config, NOW);
    expect(out.candles).toEqual(candles);
    expect(out.scaledUi?.unit).toBe("changes_in_span");
  });

  it("changes nothing, and says nothing, for an unscaled token or a mint that could not be read", () => {
    const candles = [candle(NOW, "700")];
    expect(backtestCandles(pool, MINT, candles, null, config, NOW)).toEqual({ candles, scaledUi: null });
  });

  it("keeps the candles and marks the unit not decided for a multiplier near 1", () => {
    const candles = [candle(NOW, "700")];
    const out = backtestCandles(pool, MINT, candles, scaledPricing("1.0261", "1.0261", 0), config, NOW);
    expect(out.candles).toEqual(candles);
    expect(out.scaledUi?.unit).toBe("ambiguous");
  });
});
