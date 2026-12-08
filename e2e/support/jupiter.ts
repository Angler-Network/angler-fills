import type { Page } from "@playwright/test";
import { BPS, Dec } from "./decimal";
import { DECIMALS, recordedPrices, SOL_MINT } from "./recorded";

const SLIPPAGE_BPS = 50;
/** Jupiter reports the price impact as a fraction: 0.0004 is 0.04%. */
export const SMALL_IMPACT = "0.0004";

export type QuotedPair = { inputMint: string; outputMint: string; amount: string };

/**
 * A Jupiter quote that costs `costBps` against the recorded Coingecko prices, as the live route would answer:
 * the amount out is the amount in at the recorded prices, less that cost. Prices are those of the recorded response
 * for these two tokens and SOL, which the demo reads for the same request.
 */
export function quoteAtCost(
  { inputMint, outputMint, amount }: QuotedPair,
  costBps: number,
  priceImpactPct = SMALL_IMPACT,
): Record<string, unknown> {
  const prices = recordedPrices([...new Set([inputMint, outputMint, SOL_MINT])]);
  const inDecimals = DECIMALS[inputMint];
  const outDecimals = DECIMALS[outputMint];
  const inPrice = prices[inputMint];
  const outPrice = prices[outputMint];
  if (inDecimals === undefined || outDecimals === undefined || inPrice === undefined || outPrice === undefined) {
    throw new Error("The fake quote knows only SOL, USDC and JUP.");
  }
  const valueUsd = new Dec(amount).div(new Dec(10).pow(inDecimals)).times(inPrice);
  const outAmount = valueUsd
    .times(1 - costBps / BPS)
    .div(outPrice)
    .times(new Dec(10).pow(outDecimals))
    .floor()
    .toFixed();
  return {
    inputMint,
    inAmount: amount,
    outputMint,
    outAmount,
    otherAmountThreshold: new Dec(outAmount)
      .times(1 - SLIPPAGE_BPS / BPS)
      .floor()
      .toFixed(),
    swapMode: "ExactIn",
    slippageBps: SLIPPAGE_BPS,
    platformFee: null,
    priceImpactPct,
    routePlan: [{ swapInfo: { label: "Orca" }, percent: 100 }],
  };
}

/** The answer of /api/swap/quote: the quote and where and when the server read it, as the route sends them. */
export function quoteAnswer(quote: Record<string, unknown>, readAt = new Date()): Record<string, unknown> {
  return {
    quote,
    provenance: {
      source: "swap API /quote",
      endpoint: "/swap/v1/quote",
      readAt: readAt.toISOString(),
      mode: "live",
      cacheSeconds: null,
    },
  };
}

/** Answers /api/swap/quote in the browser, so the demo never asks Jupiter. */
export async function fakeQuotes(page: Page, costBps: number, priceImpactPct = SMALL_IMPACT): Promise<void> {
  await page.route("**/api/swap/quote?**", (route) => {
    const params = new URL(route.request().url()).searchParams;
    const pair = {
      inputMint: params.get("inputMint") ?? "",
      outputMint: params.get("outputMint") ?? "",
      amount: params.get("amount") ?? "",
    };
    return route.fulfill({ json: quoteAnswer(quoteAtCost(pair, costBps, priceImpactPct)) });
  });
}
