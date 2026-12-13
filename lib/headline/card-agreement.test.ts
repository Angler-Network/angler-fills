import { describe, expect, it } from "vitest";
import type { JupiterQuote } from "@/lib/jupiter/schema";
import { parseDecimal } from "@/lib/money";
import { quotedCost } from "@/lib/pretrade/quoted-cost";
import { sizedSwapOf, tradeCostOf } from "./quote-check";

/** A Jupiter quote as both screens receive it: the same answer for the same request. */
const quote = (inAmount: string, outAmount: string) =>
  ({
    inAmount,
    outAmount,
    otherAmountThreshold: outAmount,
    priceImpactPct: "0",
    routePlan: [{ swapInfo: { label: "Meteora DLMM" } }],
  }) as unknown as JupiterQuote;

const ONE_WAY = { valueOutUsd: "0", priceCostUsd: "0", fillPriceUsd: "0", costBps: "0", betterThanPriceBps: null };
const SOL_PRICE = "57.5";
const FEE_LAMPORTS = 5000;
const feeUsd = parseDecimal(String(FEE_LAMPORTS)).div(1e9).times(SOL_PRICE).toFixed();

describe("the headline page and the swap card, given the same quotes", () => {
  it.each([
    // Read live on 13 December: $1,000 of USDC into each token and $1 of it, in base units.
    ["JUP", "1000000000", "4920150000", "1000000", "4926120"],
    ["BONK", "1000000000", "529800000000000", "1000000", "530120000"],
    ["WIF", "1000000000", "8780000000", "1000000", "8798000"],
    ["RAY", "1000000000", "891200000", "1000000", "891460"],
  ])("show the same size impact of the entry for %s", (_token, sizeIn, sizeOut, refIn, refOut) => {
    const size = quote(sizeIn, sizeOut);
    const reference = quote(refIn, refOut);
    const valueInUsd = "1000";
    const entry = sizedSwapOf(size, reference);
    const page = tradeCostOf(
      { valueInUsd, networkFeeUsd: feeUsd, oneWay: ONE_WAY },
      { referenceUsd: "1", entry, exit: entry },
      "2",
    );
    const card = quotedCost({
      quote: size,
      reference,
      valueInUsd,
      solPriceUsd: SOL_PRICE,
      networkFeeLamports: FEE_LAMPORTS,
    });
    // The card prices one swap: its size impact against the $1 quote plus the network fee, the page's entry impact.
    const pageEntry = parseDecimal(page.entryImpactBps ?? "NaN").plus(page.networkFeeBps);
    expect(parseDecimal(card.expected.totalBps).minus(pageEntry).abs().toNumber()).toBeLessThan(1e-9);
  });
});
