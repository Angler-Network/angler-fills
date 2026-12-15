import { describe, expect, it } from "vitest";
import type { ScaledUi } from "@/lib/solana/scaled-ui/scaled-ui";
import type { TokenChange } from "@/lib/solana/transaction/network-fee-read";
import { computeSwapCost } from "../../../shared/market/swap-cost";
import { candle, marketData, MINUTE, PARAMS, swap, TOKEN_A, TOKEN_B, USDC } from "@/tests/support/report-helpers";
import type { ScaledMints } from "./scaled-mints";
import { candlesInUiUnits } from "@/lib/solana/scaled-ui/scaled-ui";
import { reportedUnit, withScaledUi } from "./scaled-ui-swaps";

const WALLET = "Wallet1111111111111111111111111111111111111";
const EFFECTIVE = MINUTE - 3_600;

function mint(multiplier: string, newMultiplier: string, effective = 0): ScaledUi {
  return { multiplier, newMultiplier, newMultiplierEffectiveTimestamp: effective, readAt: "2026-12-08T16:00:00.000Z" };
}

function change(units: bigint, token = TOKEN_A): TokenChange {
  return { owner: WALLET, mint: token, units, decimals: 6 };
}

function mints(scaled: Record<string, ScaledUi> = {}, notRead: string[] = []): ScaledMints {
  return { scaled: new Map(Object.entries(scaled)), notRead: new Set(notRead) };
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
    withScaledUi(swaps, changes, WALLET, mints({ [TOKEN_A]: config }))[0];

  it("shows the amount times the multiplier in force, and names the multiplier and its source", () => {
    expect(run(mint("8", "8"))).toMatchObject({
      sold: { address: TOKEN_A, amount: "0.126184" },
      bought: { amount: "11.192513" },
      scaledUi: [{ mint: TOKEN_A, multiplier: "8", readAt: "2026-12-08T16:00:00.000Z", unit: "converted" }],
    });
  });

  it.each([
    [
      "an effective time of 0: the mint keeps no history, so the multiplier is the one read today",
      mint("8", "8"),
      MINUTE + 30,
      "8",
      "as_read",
    ],
    ["after the last update: the new multiplier was in force", mint("2", "8", EFFECTIVE), MINUTE + 30, "8", "in_force"],
    [
      "before the last update: the old multiplier may not be the one in force then",
      mint("2", "8", EFFECTIVE),
      EFFECTIVE - 1,
      "2",
      "as_read",
    ],
  ])("labels the multiplier of a swap with %s", (_name, config, timestamp, multiplier, basis) => {
    const swapped = swap({ ...sold("0.015773"), timestamp });
    const [row] = withScaledUi([swapped], changes, WALLET, mints({ [TOKEN_A]: config }));
    expect(row?.scaledUi).toMatchObject([{ multiplier, basis }]);
  });

  it("leaves a swap alone when the multiplier in force is 1", () => {
    const before = swap({ ...sold("0.015773"), timestamp: EFFECTIVE - 1 });
    expect(run(mint("1", "8", EFFECTIVE), [before])).toBe(before);
  });

  it("takes the amounts as raw, and says it assumed so, when the transaction cannot tell: a route that returns to the same token", () => {
    const loop = new Map([["sig-1", [change(0n)]]]);
    const [converted] = withScaledUi([sold("0.015773")], loop, WALLET, mints({ [TOKEN_A]: mint("8", "8") }));
    expect(converted).toMatchObject({ sold: { amount: "0.126184" }, scaledUi: [{ unit: "converted_assumed" }] });
  });

  it("changes nothing when Coingecko already reports the wallet's units, and says so", () => {
    const already = sold("0.126184");
    expect(run(mint("8", "8"), [already])).toEqual({
      ...already,
      scaledUi: [expect.objectContaining({ unit: "already_ui" })],
    });
  });

  it("changes nothing for a token without the extension", () => {
    const plain = sold("0.015773");
    expect(withScaledUi([plain], changes, WALLET, mints())[0]).toBe(plain);
  });

  it("leaves a token whose mint could not be read as Coingecko reports it, and says the multiplier was not read", () => {
    const unread = sold("0.015773");
    const [row] = withScaledUi([unread], changes, WALLET, mints({}, [TOKEN_A]));
    expect(row).toEqual({ ...unread, scaledUi: [{ mint: TOKEN_A, unit: "not_read" }] });
  });

  it("converts the executed price of the scaled side by the same multiplier", () => {
    const priced = swap({ ...sold("0.015773"), executedSoldPriceUsd: "711.29" });
    expect(run(mint("8", "8"), [priced])?.executedSoldPriceUsd?.startsWith("88.91125")).toBe(true);
  });

  describe("a swap between two scaled tokens", () => {
    // Sold 15,773 raw units of A (multiplier 8) for 12,345 raw units of B (multiplier 1.0261): the wallet shows 0.126184 and 0.0126672045.
    const between = swap({
      sold: { address: TOKEN_A, amount: "0.015773" },
      bought: { address: TOKEN_B, amount: "0.012345" },
      executedSoldPriceUsd: "711.29",
      executedBoughtPriceUsd: "900",
    });
    const both = new Map([["sig-1", [change(-15_773n, TOKEN_A), change(12_345n, TOKEN_B)]]]);
    const config = mints({ [TOKEN_A]: mint("8", "8"), [TOKEN_B]: mint("1.0261", "1.0261") });

    it("converts both sides, each with its own multiplier", () => {
      const [row] = withScaledUi([between], both, WALLET, config);
      expect(row).toMatchObject({
        sold: { amount: "0.126184" },
        bought: { amount: "0.0126672045" },
        scaledUi: [
          { mint: TOKEN_A, multiplier: "8", unit: "converted" },
          { mint: TOKEN_B, multiplier: "1.0261", unit: "converted" },
        ],
      });
      expect(row?.executedSoldPriceUsd?.startsWith("88.91125")).toBe(true);
      expect(row?.executedBoughtPriceUsd?.startsWith("877.1")).toBe(true);
    });

    it("checks the unit of each side on its own: one converted, one already in the wallet's units", () => {
      const mixed = swap({ ...between, bought: { address: TOKEN_B, amount: "0.012667" } });
      const [row] = withScaledUi([mixed], both, WALLET, config);
      expect(row).toMatchObject({
        sold: { amount: "0.126184" },
        bought: { amount: "0.012667" },
        scaledUi: [{ unit: "converted" }, { unit: "already_ui" }],
      });
    });

    it("keeps the side whose mint could not be read and converts the other", () => {
      const [row] = withScaledUi([between], both, WALLET, mints({ [TOKEN_A]: mint("8", "8") }, [TOKEN_B]));
      expect(row).toMatchObject({
        sold: { amount: "0.126184" },
        bought: { amount: "0.012345" },
        scaledUi: [{ unit: "converted" }, { mint: TOKEN_B, unit: "not_read" }],
      });
    });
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
      mints({ [TOKEN_A]: config }),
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
