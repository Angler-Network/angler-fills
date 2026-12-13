import { describe, expect, it } from "vitest";
import type { JupiterQuote } from "@/lib/jupiter/schema";
import { Money } from "@/lib/money";
import type { PoolPricing } from "@/lib/solana/scaled-unit";
import { USDC } from "@/lib/solana/tokens";
import { estimateTradeCost } from "./cost";
import { estimatePerLegBps, planQuote, quoteFigures, type TokenAsRead } from "./quote-check";
import type { Side } from "./types";
import { POOL, RULE } from "./test-helpers";

const TOKEN = "TokenA11111111111111111111111111111111111111";
const UNIT = { tolerancePercent: 20, nowSeconds: 1_800_000_000 };
const NO_FEE = { networkFeeLamports: 5000, solPriceUsd: null };
const FEE = { networkFeeLamports: 5000, solPriceUsd: "200" };
const PER_LEG = "48";

const usdc = (priceUsd: string) => ({ mint: USDC.mint, symbol: "USDC", decimals: USDC.decimals, priceUsd });

const token = (poolPriceUsd: string | null, decimals: number | undefined, pricing: PoolPricing | null = null) =>
  ({ mint: TOKEN, symbol: "TKN", decimals, poolPriceUsd, pricing }) satisfies TokenAsRead;

/** A wallet shows 8 per raw token; the quote anchor says a raw token is worth $705. */
const scaledByEight = (rawPriceUsd: string | null): PoolPricing => ({
  scaledUi: {
    multiplier: "8",
    newMultiplier: "8",
    newMultiplierEffectiveTimestamp: 0,
    readAt: "2026-12-12T18:00:00.000Z",
  },
  rawPriceUsd,
});

function quote(inAmount: string, outAmount: string): JupiterQuote {
  return {
    inputMint: "in",
    inAmount,
    outputMint: "out",
    outAmount,
    otherAmountThreshold: outAmount,
    swapMode: "ExactIn",
    slippageBps: 50,
    priceImpactPct: "0.001",
    routePlan: [{ swapInfo: { label: "Meteora DLMM" } }, { swapInfo: { label: "Raydium" } }],
  };
}

/** The app's decimals are exact to 60 digits; the expected values here are written to the digits that matter. */
const near = (actual: string | null, expected: string) => new Money(actual ?? "NaN").minus(expected).abs().lt("1e-9");

describe("a backtest rule's swap, quoted and costed against Coingecko's prices", () => {
  it.each([
    {
      name: "a buy of $1,000 of JUP as quoted on 12 December: 35 bps one way, fees included",
      side: "buy" as Side,
      usdcPrice: "1",
      read: token("0.195658", 6),
      amount: "1000000000",
      outAmount: "5092990000",
      cost: NO_FEE,
      costBps: "35.1576258",
      fillPriceUsd: "0.1963483140552013650",
      betterThanPriceBps: null,
    },
    {
      name: "a sell pays the token for the same dollars, network fee included",
      side: "sell" as Side,
      usdcPrice: "1",
      read: token("2", 9),
      amount: "500000000000",
      outAmount: "995000000",
      cost: FEE,
      costBps: "50.01",
      fillPriceUsd: "1.99",
      betterThanPriceBps: null,
    },
    {
      name: "USDC off par pays more USDC for the same dollars, rounded down to a base unit",
      side: "buy" as Side,
      usdcPrice: "0.9998",
      read: token("0.2", 6),
      amount: "1000200040",
      outAmount: "4990000000",
      cost: NO_FEE,
      costBps: "19.99999992016",
      fillPriceUsd: "0.2004008016016032064",
      betterThanPriceBps: null,
    },
    {
      name: "a scaled UI token priced per wallet token is sold in raw units at the wallet price times the multiplier",
      side: "sell" as Side,
      usdcPrice: "1",
      read: token("87.5", 9, scaledByEight("705")),
      amount: "1428571428",
      outAmount: "997000000",
      cost: NO_FEE,
      costBps: "29.999996012",
      fillPriceUsd: "697.90000027916000011166",
      betterThanPriceBps: null,
    },
    {
      name: "a fill better than the Coingecko price costs nothing, and says by how much it beat it",
      side: "buy" as Side,
      usdcPrice: "1",
      read: token("0.2", 6),
      amount: "1000000000",
      outAmount: "5200000000",
      cost: NO_FEE,
      costBps: "0",
      fillPriceUsd: "0.192307692307692307692",
      betterThanPriceBps: "400",
    },
  ])("$name", ({ side, usdcPrice, read, amount, outAmount, cost, costBps, fillPriceUsd, betterThanPriceBps }) => {
    const plan = planQuote(side, "1000", read, usdc(usdcPrice), UNIT);
    if ("reason" in plan) throw new Error(plan.reason);
    expect(plan.amount).toBe(amount);
    expect([plan.input.mint, plan.output.mint]).toEqual(side === "buy" ? [USDC.mint, TOKEN] : [TOKEN, USDC.mint]);

    const figures = quoteFigures(side, quote(amount, outAmount), plan, cost, PER_LEG);
    expect(figures).not.toBeNull();
    expect(near(figures?.costBps ?? null, costBps), `cost ${figures?.costBps}`).toBe(true);
    expect(near(figures?.fillPriceUsd ?? null, fillPriceUsd), `fill ${figures?.fillPriceUsd}`).toBe(true);
    expect(figures?.betterThanPriceBps ?? null).toBe(betterThanPriceBps);
    expect(near(figures?.differenceBps ?? null, new Money(PER_LEG).minus(costBps).toFixed())).toBe(true);
    expect(figures?.route).toEqual(["Meteora DLMM", "Raydium"]);
  });

  it.each([
    ["the token is USDC", "buy", { ...token("1", 6), mint: USDC.mint }, "USDC"],
    ["Coingecko gives no decimals", "buy", token("0.2", undefined), "no decimals for TKN"],
    ["Coingecko has no price", "sell", token(null, 6), "no price for TKN"],
    [
      "a scaled token's price unit cannot be decided",
      "sell",
      token("87.5", 9, scaledByEight(null)),
      "could not be decided",
    ],
    [
      "the size is less than one base unit of the token sold",
      "sell",
      token("1e12", 0),
      "less than one base unit of TKN",
    ],
  ] as const)("asks for no quote when %s", (_name, side, read, reason) => {
    const plan = planQuote(side, "1000", read, usdc("1"), UNIT);
    expect("reason" in plan ? plan.reason : "a plan").toContain(reason);
  });

  it("holds the quote against the estimate of one swap: half the round trip, impact plus one network fee", () => {
    // Size 1000 in 1998000: 1 USD of impact and 0.001 USD of fee per swap.
    const estimate = estimateTradeCost(RULE, POOL, { ...FEE, quotedImpact: null });
    expect(estimatePerLegBps(estimate)).toBe("10.01");
    expect(new Money(estimatePerLegBps(estimate)).times(2).toFixed()).toBe(estimate.estimatedCostBps);
  });
});
