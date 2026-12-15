import { describe, expect, it } from "vitest";
import type { Candle } from "@/lib/coingecko/endpoints/ohlcv";
import type { PoolPricing, PriceScaledUi } from "@/lib/solana/scaled-ui/scaled-unit";
import { sampleAddress } from "@/tests/support/solana-samples";
import type { PoolView } from "../api";
import { candlesInWalletUnits, withScaledUnits } from "./scaled-pools";

const STOCK = sampleAddress(1);
const OTHER = sampleAddress(2);
const NOW = 1_800_000_000;
const config = {
  multiplier: "8",
  newMultiplier: "8",
  newMultiplierEffectiveTimestamp: 0,
  readAt: "2026-12-08T16:00:00.000Z",
};
const scaled: PoolPricing = { scaledUi: config, rawPriceUsd: "700" };

function pool(address: string, price: string, side: "base" | "quote" = "base"): PoolView {
  const token = (mint: string) => ({ address: mint, symbol: "T", name: "T" });
  return {
    address,
    name: address,
    baseToken: token(side === "base" ? STOCK : OTHER),
    quoteToken: token(side === "base" ? OTHER : STOCK),
    baseTokenPriceUsd: side === "base" ? price : "1",
    quoteTokenPriceUsd: side === "quote" ? price : "1",
    reserveInUsd: "250000",
    volumeH24Usd: "9000",
    createdAt: null,
  };
}

describe("withScaledUnits", () => {
  it("converts the pools that price a raw token, keeps the ones that price a wallet token, and leaves USD figures alone", () => {
    const pools = withScaledUnits([pool("raw", "700"), pool("wallet", "87.5", "quote")], STOCK, scaled, 20, NOW);
    expect(pools[0]).toMatchObject({
      baseTokenPriceUsd: "87.5",
      scaledUi: { unit: "converted" },
      reserveInUsd: "250000",
    });
    expect(pools[1]).toMatchObject({ quoteTokenPriceUsd: "87.5", scaledUi: { unit: "already_wallet" } });
  });

  it("marks a pool whose unit cannot be decided and keeps its price", () => {
    const [only] = withScaledUnits([pool("odd", "300")], STOCK, scaled, 20, NOW);
    expect(only).toMatchObject({ baseTokenPriceUsd: "300", scaledUi: { unit: "not_decided" } });
  });

  it("shows nothing for a token that is not scaled or whose mint could not be read, and leaves other tokens' pools alone", () => {
    const pools = [pool("a", "700")];
    expect(withScaledUnits(pools, STOCK, null, 20, NOW)).toEqual(pools);
    expect(withScaledUnits(pools, sampleAddress(9), scaled, 20, NOW)).toEqual(pools);
  });

  it("marks the pools of a multiplier near 1 as not decided and keeps their price", () => {
    const near = { scaledUi: { ...config, multiplier: "1.0261", newMultiplier: "1.0261" }, rawPriceUsd: "700" };
    const [only] = withScaledUnits([pool("near", "705")], STOCK, near, 20, NOW);
    expect(only).toMatchObject({ baseTokenPriceUsd: "705", scaledUi: { unit: "ambiguous" } });
  });
});

describe("candlesInWalletUnits", () => {
  const candle = (time: number, close: string): Candle => ({
    time,
    open: close,
    high: close,
    low: close,
    close,
    volume: "1234",
  });
  const converted = (multiplier: PriceScaledUi["config"]): PriceScaledUi => ({
    mint: STOCK,
    unit: "converted",
    config: multiplier,
  });

  it("divides each candle by the multiplier of its own minute and keeps the volume in USD", () => {
    const stepped = { ...config, multiplier: "1", newMultiplier: "8", newMultiplierEffectiveTimestamp: NOW };
    const out = candlesInWalletUnits([candle(NOW - 60, "100"), candle(NOW, "800")], converted(stepped));
    expect(out.map((c) => c.close)).toEqual(["100", "100"]);
    expect(out.map((c) => c.volume)).toEqual(["1234", "1234"]);
  });

  it.each([
    ["a pool that already prices wallet tokens", { mint: STOCK, unit: "already_wallet" as const, config }],
    ["a pool whose unit is not decided", { mint: STOCK, unit: "not_decided" as const, config }],
    ["a token that is not scaled", undefined],
  ])("does not change the candles of %s", (_name, scaledUi) => {
    const candles = [candle(NOW, "800")];
    expect(candlesInWalletUnits(candles, scaledUi)).toEqual(candles);
  });
});
