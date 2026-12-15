import { describe, expect, it } from "vitest";
import type { JupiterQuote } from "@/lib/jupiter/schema";
import { roundTripShares } from "@/lib/jupiter/quoted-cost";
import { parseDecimal } from "@/lib/shared/money";
import { quotedCost } from "@/lib/pretrade/quoted-cost";
import { runGuard } from "../arm/trigger/guard";
import { estimatePerLegBps, sizedSwapOf, tradeCostOf } from "../quote-check/quote-check";

/** A Jupiter quote as every screen receives it: the same answer for the same request. */
const quote = (inAmount: string, outAmount: string) =>
  ({
    inAmount,
    outAmount,
    otherAmountThreshold: outAmount,
    priceImpactPct: "0",
    routePlan: [{ swapInfo: { label: "Whirlpool" } }],
  }) as unknown as JupiterQuote;

const ONE_WAY = { valueOutUsd: "0", priceCostUsd: "0", fillPriceUsd: "0", costBps: "0", betterThanPriceBps: null };
const JUP_MINT = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";
const SOL_PRICE = "56.49";
// The fee the live $3 swap of 14 December paid: 5,000 lamports base and 16,909 priority.
const FEE = { baseLamports: 5000, priorityLamports: 16909, lamports: 21909, units: 200000, microLamports: 84542 };
const feeUsd = parseDecimal(String(FEE.lamports)).div(1e9).times(SOL_PRICE).toFixed();

describe("the swap card, the guard and the headline page, given the same quotes", () => {
  it.each([
    // USDC to JUP read live on 14 December 2026: the swap, $1 each way, and selling what the swap bought straight back.
    ["$3 of JUP", "3", ["3000000", "15621900"], ["1000000", "5225575"], ["15621900", "2985900"], ["5200000", "994677"]],
    [
      "$1,000 of JUP",
      "1000",
      ["1000000000", "4920150000"],
      ["1000000", "4926120"],
      ["4920150000", "996100000"],
      ["4900000", "993600"],
    ],
    [
      "$1,000 of WIF",
      "1000",
      ["1000000000", "8780000000"],
      ["1000000", "8798000"],
      ["8780000000", "995600000"],
      ["8700000", "988300"],
    ],
  ])("count the same all-in cost of the entry for %s", (_name, sizeUsd, entrySize, entryRef, exitSize, exitRef) => {
    const q = (pair: string[]) => quote(pair[0] ?? "", pair[1] ?? "");
    const trip = roundTripShares(
      { size: q(entrySize), reference: q(entryRef) },
      { size: q(exitSize), reference: q(exitRef) },
    );
    const guard = runGuard({
      rule: {
        token: JUP_MINT,
        side: "buy",
        minImportance: 20,
        keyword: "",
        sizeUsd,
        holdingMinutes: 60,
        maxCostBps: "1000",
      },
      pool: { address: "pool", liquidityUsd: "10000000" },
      networkFeeLamports: FEE.lamports,
      solPriceUsd: SOL_PRICE,
      thinShare: "0.01",
      quotePriceImpact: "0",
      payPriceUsd: "1",
      measured: { entry: trip.entry, exit: trip.exit },
      edge: null,
      allowMissingPrices: false,
    });
    const card = quotedCost({
      quote: q(entrySize),
      reference: q(entryRef),
      sellReference: q(exitRef),
      valueInUsd: sizeUsd,
      solPriceUsd: SOL_PRICE,
      networkFee: FEE,
    });
    const page = tradeCostOf(
      { valueInUsd: sizeUsd, networkFeeUsd: feeUsd, oneWay: ONE_WAY },
      { referenceUsd: "1", entry: sizedSwapOf(q(entrySize), q(entryRef)), exit: sizedSwapOf(q(exitSize), q(exitRef)) },
      "2",
    );
    if (guard.estimate === null) throw new Error("the guard made no estimate");
    const guardEntry = parseDecimal(estimatePerLegBps(guard.estimate));
    expect(parseDecimal(card.expected.totalBps).minus(guardEntry).abs().toNumber()).toBeLessThan(1e-9);
    expect(parseDecimal(card.expected.totalBps).minus(page.entryBps).abs().toNumber()).toBeLessThan(1e-9);
  });
});
