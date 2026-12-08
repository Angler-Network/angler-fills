import { describe, expect, it } from "vitest";
import type { ScaledUi } from "@/lib/solana/scaled-ui";
import type { TokenChange } from "@/lib/solana/transaction-fee";
import { computeSwapCost } from "../swap-cost";
import { candle, marketData, MINUTE, PARAMS, swap, TOKEN_A, USDC } from "../test-helpers";
import { candlesInUiUnits, reportedUnit, withScaledUi } from "./scaled-ui-swaps";

const WALLET = "Wallet1111111111111111111111111111111111111";
const EFFECTIVE = MINUTE - 3_600;

function mint(multiplier: string, newMultiplier: string, effective = 0): ScaledUi {
  return { multiplier, newMultiplier, newMultiplierEffectiveTimestamp: effective, readAt: "2026-12-08T16:00:00.000Z" };
}

function change(units: bigint): TokenChange {
  return { owner: WALLET, mint: TOKEN_A, units, decimals: 6 };
}

// The live evidence: the wallet sold 15,773 raw units of a stock token (0.126184 in its wallet at a multiplier of 8) for 11.192513 USDC.
const sold = (amount: string) =>
  swap({ sold: { address: TOKEN_A, amount }, bought: { address: USDC, amount: "11.192513" } });

describe("which unit Coingecko reports a scaled token in", () => {
  it.each([
    ["the on-chain amount: raw", [sold("0.015773")], -15_773n, "8", "raw"],
    ["the amount times the multiplier: the wallet's units", [sold("0.126184")], -15_773n, "8", "ui"],
    ["a dividend factor, raw", [sold("0.015773")], -15_773n, "1.0261", "raw"],
    ["a dividend factor, the wallet's units", [sold("0.016185")], -15_773n, "1.0261", "ui"],
    [
      "two swaps of one transaction that add up to the balance change",
      [sold("0.010000"), sold("0.005773")],
      -15_773n,
      "8",
      "raw",
    ],
    ["an amount that is neither", [sold("0.2")], -15_773n, "8", "unknown"],
    [
      "a transaction that did not touch the wallet's balance of the token",
      [sold("0.015773")],
      undefined,
      "8",
      "unknown",
    ],
    ["an amount too small to tell the two apart", [sold("0.000003")], -3n, "1.0261", "unknown"],
  ] as const)("%s", (_name, swaps, units, multiplier, expected) => {
    const found = units === undefined ? undefined : change(units);
    expect(reportedUnit(swaps, TOKEN_A, found, multiplier)).toBe(expected);
  });
});

describe("the swaps of a scaled token in the wallet's units", () => {
  const changes = new Map([["sig-1", [change(-15_773n)]]]);
  const run = (config: ScaledUi, swaps = [sold("0.015773")]) =>
    withScaledUi(swaps, changes, WALLET, new Map([[TOKEN_A, config]]))[0];

  it("shows the amount times the multiplier in force, names the multiplier and its source, and leaves the USD price per raw unit to the candles", () => {
    expect(run(mint("8", "8"))).toMatchObject({
      sold: { address: TOKEN_A, amount: "0.126184" },
      bought: { amount: "11.192513" },
      scaledUi: { mint: TOKEN_A, multiplier: "8", readAt: "2026-12-08T16:00:00.000Z", unit: "converted" },
    });
  });

  it("uses the multiplier of the swap's own time: the old one before the effective time, the new one after", () => {
    const config = mint("1", "8", EFFECTIVE);
    expect(run(config, [sold("0.015773")])?.scaledUi?.multiplier).toBe("8");
    const before = swap({ ...sold("0.015773"), timestamp: EFFECTIVE - 1 });
    expect(run(config, [before])).toBe(before);
  });

  it("takes the amounts as raw, and says it assumed so, when the transaction cannot tell: a route that returns to the same token", () => {
    const loop = new Map([["sig-1", [change(0n)]]]);
    const [converted] = withScaledUi([sold("0.015773")], loop, WALLET, new Map([[TOKEN_A, mint("8", "8")]]));
    expect(converted).toMatchObject({ sold: { amount: "0.126184" }, scaledUi: { unit: "converted_assumed" } });
  });

  it("changes nothing when Coingecko already reports the wallet's units, and says so", () => {
    const already = sold("0.126184");
    expect(run(mint("8", "8"), [already])).toEqual({
      ...already,
      scaledUi: expect.objectContaining({ unit: "already_ui" }),
    });
  });

  it("changes nothing for a token without the extension", () => {
    const plain = sold("0.015773");
    expect(withScaledUi([plain], changes, WALLET, new Map())[0]).toBe(plain);
  });

  it("converts the executed price of the scaled side by the same multiplier", () => {
    const priced = swap({ ...sold("0.015773"), executedSoldPriceUsd: "711.29" });
    expect(run(mint("8", "8"), [priced])?.executedSoldPriceUsd?.startsWith("88.91125")).toBe(true);
  });
});

describe("the cost of a swap of a scaled token", () => {
  const rawCandles = [candle(MINUTE - 60, "711.29", "711.29")];
  const stableCandles = [candle(MINUTE - 60, "1", "1")];

  it.each([
    ["a split of 8", mint("8", "8")],
    ["a multiplier of 8.000000606916512", mint("8.000000606916512", "8.000000606916512")],
    ["a dividend factor of 1.0261", mint("1.0261", "1.0261")],
  ])("is the same in USD whichever unit the amounts and prices are shown in: %s", (_name, config) => {
    const raw = sold("0.015773");
    const converted = withScaledUi(
      [raw],
      new Map([["sig-1", [change(-15_773n)]]]),
      WALLET,
      new Map([[TOKEN_A, config]]),
    )[0];
    if (converted === undefined) throw new Error("no swap");
    const before = computeSwapCost(raw, marketData({ soldCandles: rawCandles, boughtCandles: stableCandles }), PARAMS);
    const after = computeSwapCost(
      converted,
      marketData({ soldCandles: candlesInUiUnits(rawCandles, config), boughtCandles: stableCandles }),
      PARAMS,
    );
    if (before.status !== "priced" || after.status !== "priced") throw new Error("not priced");
    for (const key of ["valueIn", "valueOut", "priceCost", "totalCost", "costBps"] as const) {
      expect(Number(after[key])).toBeCloseTo(Number(before[key]), 9);
    }
    expect(converted.sold.amount).not.toBe(raw.sold.amount);
  });

  it("divides each candle by the multiplier of its own minute", () => {
    const config = mint("1", "8", EFFECTIVE);
    const [old, current] = candlesInUiUnits(
      [candle(EFFECTIVE - 60, "100", "100"), candle(EFFECTIVE, "800", "800")],
      config,
    );
    expect([old?.close, current?.close]).toEqual(["100", "100"]);
  });
});
