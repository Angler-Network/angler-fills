import { describe, expect, it } from "vitest";
import type { SwapToken } from "@/lib/solana/tokens";
import { balanceText, maxAmountText, shortfallText, typedAmountUnits, type Holding } from "./balance";

const SOL: SwapToken = { mint: "So11111111111111111111111111111111111111112", symbol: "SOL", decimals: 9 };
const USDC: SwapToken = { mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", symbol: "USDC", decimals: 6 };
const STOCK: SwapToken = {
  mint: "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB",
  symbol: "TSLAx",
  decimals: 8,
  scaledUi: { multiplier: "2", newMultiplier: "2", newMultiplierEffectiveTimestamp: 0, readAt: "2026-12-12T00:00:00Z" },
};

const reserveLamports = 10_000_000;
const sol = (units: string): Holding => ({ token: SOL, units, isNative: true, reserveLamports, seconds: 0 });
const usdc = (units: string): Holding => ({ token: USDC, units, isNative: false, reserveLamports, seconds: 0 });

describe("shortfallText", () => {
  const cases: [name: string, holding: Holding, amount: string | null, text: string | null][] = [
    ["more SOL than the wallet holds", sol("20000000"), "1000000000", "Not enough SOL (balance 0.02)"],
    ["more USDC than the wallet holds", usdc("1500000"), "1500001", "Not enough USDC (balance 1.5)"],
    [
      "all the SOL, which leaves nothing for fees",
      sol("20000000"),
      "20000000",
      "Keep 0.01 SOL for fees (balance 0.02)",
    ],
    ["SOL up to the reserve", sol("20000000"), "10000000", null],
    ["all of a token that pays no fee", usdc("1500000"), "1500000", null],
    ["no amount yet", sol("0"), null, null],
  ];
  it.each(cases)("%s", (_name, holding, amount, text) => {
    expect(shortfallText(holding, amount)).toBe(text);
  });
});

describe("Max", () => {
  it("keeps the fee reserve of SOL and sells all of another token, exactly", () => {
    expect(maxAmountText(sol("20000000"))).toBe("0.01");
    expect(maxAmountText(sol("5000000"))).toBe("0");
    expect(maxAmountText(usdc("1234567"))).toBe("1.234567");
  });

  it("shows a scaled token as the wallet does, raw amount times the multiplier", () => {
    const holding: Holding = { token: STOCK, units: "150000000", isNative: false, reserveLamports, seconds: 1 };
    expect(balanceText(holding)).toBe("3");
    expect(maxAmountText(holding)).toBe("3");
  });
});

describe("typedAmountUnits", () => {
  it("turns the amount the wallet shows into the raw units of a scaled token", () => {
    expect(typedAmountUnits("3", STOCK, 1)).toBe("150000000");
    expect(typedAmountUnits("1.5", USDC, 1)).toBe("1500000");
    expect(typedAmountUnits("0", USDC, 1)).toBeNull();
    expect(typedAmountUnits(".", STOCK, 1)).toBeNull();
  });
});
