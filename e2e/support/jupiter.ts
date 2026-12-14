import type { Page } from "@playwright/test";
import { BPS, Dec } from "./decimal";
import { DECIMALS, QUOTE_REFERENCE_USD, recordedPrices, SOL_MINT } from "./recorded";

const SLIPPAGE_BPS = 50;
/** Jupiter reports the price impact as a fraction: 0.0004 is 0.04%. */
export const SMALL_IMPACT = "0.0004";

export type QuotedPair = { inputMint: string; outputMint: string; amount: string };

/**
 * A quote worth at least this many times `QUOTE_REFERENCE_USD` is at a trade's size and loses its price impact; a
 * smaller one is a reference quote (the card and the guard round its amount, so it is near, not at, the reference).
 */
const SIZE_MULTIPLE = 10;

function decimalsAndPrices({ inputMint, outputMint }: QuotedPair) {
  const prices = recordedPrices([...new Set([inputMint, outputMint, SOL_MINT])]);
  const inDecimals = DECIMALS[inputMint];
  const outDecimals = DECIMALS[outputMint];
  const inPrice = prices[inputMint];
  const outPrice = prices[outputMint];
  if (inDecimals === undefined || outDecimals === undefined || inPrice === undefined || outPrice === undefined) {
    throw new Error("The fake quote knows only SOL, USDC and JUP.");
  }
  return { inDecimals, outDecimals, inPrice, outPrice };
}

/** The value of the pair's input at the recorded prices, in USD. */
function valueUsdOf(pair: QuotedPair): InstanceType<typeof Dec> {
  const { inDecimals, inPrice } = decimalsAndPrices(pair);
  return new Dec(pair.amount).div(new Dec(10).pow(inDecimals)).times(inPrice);
}

/** True for a reference quote, of about `QUOTE_REFERENCE_USD`: it pays the base rate with no price impact. */
export function isReferenceQuote(pair: QuotedPair): boolean {
  return valueUsdOf(pair).lt(new Dec(QUOTE_REFERENCE_USD).times(SIZE_MULTIPLE));
}

/**
 * A Jupiter quote as the live route would answer: every amount at the same base rate, the recorded prices less
 * `costBps`, and a quote at a trade's size (see `isReferenceQuote`) loses `priceImpactPct` of its output on top, in
 * either direction, as a deeper fill would. The cost the card and the guard measure against the reference is that
 * impact. Prices are those of each token's default pool in the recorded pool lists, which the demo reads.
 */
export function quoteAtCost(
  { inputMint, outputMint, amount }: QuotedPair,
  costBps: number,
  priceImpactPct = SMALL_IMPACT,
): Record<string, unknown> {
  const { outDecimals, outPrice } = decimalsAndPrices({ inputMint, outputMint, amount });
  const valueUsd = valueUsdOf({ inputMint, outputMint, amount });
  const impact = isReferenceQuote({ inputMint, outputMint, amount }) ? 0 : priceImpactPct;
  const outAmount = valueUsd
    .times(1 - costBps / BPS)
    .times(new Dec(1).minus(impact))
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

/** The network fee every fake quote's swap is expected to pay: the base fee and a priority fee at the unit floor. */
export const FAKE_NETWORK_FEE = {
  baseLamports: 5000,
  priorityLamports: 10000,
  lamports: 15000,
  units: 200000,
  microLamports: 50000,
};

/** The answer of /api/swap/quote: the quote, where and when the server read it, and its swap's fee, as the route sends them. */
export function quoteAnswer(quote: Record<string, unknown>, readAt = new Date()): Record<string, unknown> {
  return {
    quote,
    networkFee: FAKE_NETWORK_FEE,
    provenance: {
      source: "swap API /quote",
      endpoint: "/swap/v1/quote",
      readAt: readAt.toISOString(),
      mode: "live",
      cacheSeconds: null,
    },
  };
}

/** Every quote the fake answered, in order: the swap card's reference quotes are the ones `isReferenceQuote` marks. */
export type AnsweredQuotes = { pair: QuotedPair; quote: Record<string, unknown> }[];

/**
 * Answers /api/swap/quote in the browser with `quoteAtCost`, so the demo never asks Jupiter: the cost the card and the
 * guard measure between a quote at size and its reference is `priceImpactPct`, less the rounding of the amounts.
 */
export async function fakeQuotes(page: Page, costBps: number, priceImpactPct = SMALL_IMPACT): Promise<AnsweredQuotes> {
  const answered: AnsweredQuotes = [];
  await page.route("**/api/swap/quote?**", (route) => {
    const params = new URL(route.request().url()).searchParams;
    const pair = {
      inputMint: params.get("inputMint") ?? "",
      outputMint: params.get("outputMint") ?? "",
      amount: params.get("amount") ?? "",
    };
    const quote = quoteAtCost(pair, costBps, priceImpactPct);
    answered.push({ pair, quote });
    return route.fulfill({ json: quoteAnswer(quote) });
  });
  return answered;
}
