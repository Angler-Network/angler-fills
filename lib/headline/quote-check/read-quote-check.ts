import "server-only";
import { poolRuleOf } from "@/lib/spot/env";
import type { Pool } from "@/lib/coingecko/endpoints/pool";
import { coingeckoProvenance } from "@/lib/coingecko/provenance";
import { collectReadTime } from "@/lib/coingecko/read-time";
import { tokenPools } from "@/lib/coingecko/endpoints/token-pools";
import type { AppConfig } from "@/lib/config/config";
import { fetchQuote } from "@/lib/jupiter/client";
import { toJupiterFailure } from "@/lib/jupiter/http";
import { quoteProvenance } from "@/lib/jupiter/quote-answer";
import type { JupiterQuote } from "@/lib/jupiter/schema";
import type { Provenance } from "@/lib/shared/provenance";
import type { PoolPricing } from "@/lib/solana/scaled-ui/scaled-unit";
import { networkFeeEstimate } from "@/lib/swap/quote/fee-estimate";
import type { NetworkFeeEstimate } from "@/lib/swap/quote/fee-estimate-schema";
import { USDC } from "@/lib/solana/tokens";
import { mainPool } from "@/lib/spot/pools/main-pool";
import { poolsHolding, tokenPriceUsd, tokenSide } from "@/lib/spot/pools/pools";
import { MS_PER_SECOND } from "@/lib/shared/time";
import {
  estimatePerLegBps,
  planQuote,
  quoteFigures,
  sizedSwapOf,
  tradeCostOf,
} from "@/lib/headline/quote-check/quote-check";
import { referenceAmount } from "@/lib/jupiter/quoted-cost";
import type { QuoteCheck, QuotedToken } from "@/lib/headline/quote-check/quote-check-schema";
import type { CostEstimate, FeeParams, Rule } from "@/lib/headline/types";

const PRICES_SOURCE = {
  source: "token pools (the token's, USDC's)",
  endpoint: "/onchain/networks/{network}/tokens/{token}/pools",
};

const DEMO_MODE =
  "Demo mode reads no live quote: the Coingecko prices here are a recording, and a quote of now held against them would measure how the market moved since, not the cost.";

type NotRead = { status: "not_read"; reason: string };

/** The quote of one swap and the prices it is held against, before the backtest's SOL price is known. */
export type QuoteLeg =
  | {
      status: "read";
      input: QuotedToken;
      output: QuotedToken;
      quote: JupiterQuote;
      /**
       * The quotes the cost of each swap is measured with: the entry's reference quote, and the exit (selling what the
       * entry bought) at size and at its reference. Null when Jupiter did not answer all three.
       */
      sized: {
        referenceUsd: string;
        entryReference: JupiterQuote;
        exitSize: JupiterQuote;
        exitReference: JupiterQuote;
      } | null;
      pricePool: { address: string; name: string };
      /** The network fee the entry swap is expected to pay, base and priority (`networkFeeEstimate`); each swap of the trade pays it. */
      networkFee: NetworkFeeEstimate;
      quoteProvenance: Provenance;
      pricesProvenance: Provenance;
    }
  | NotRead;

type QuoteLegArgs = {
  rule: Rule;
  /** The token's main pool, read by the backtest: its price is the token's. */
  pool: Pool;
  token: { address: string; symbol: string };
  pricing: Promise<PoolPricing | null>;
  /** When Coingecko sent the token's pools. */
  poolsReadAt: Date | null;
  config: AppConfig;
  now: Date;
};

const notRead = (reason: string): NotRead => ({ status: "not_read", reason });

const times = (dates: (Date | null)[]) => dates.filter((date) => date !== null).map((date) => date.getTime());

async function usdcPrice(config: AppConfig): Promise<{ priceUsd: string | null; readAt: Date | null }> {
  const { value, upstreamReadAt } = await collectReadTime(() =>
    Promise.all([USDC.mint, config.solMint].map((tokenAddress) => tokenPools({ tokenAddress }, config))),
  );
  const pools = poolsHolding(value, USDC.mint);
  const { pool } = mainPool(pools, USDC.mint, poolRuleOf(config.spot, config.quoteAssetAddresses));
  return { priceUsd: pool === undefined ? null : tokenPriceUsd(pool, USDC.mint), readAt: upstreamReadAt };
}

/**
 * Two Jupiter quotes per backtest answer: the swap that opens the rule's trade at its size, and the swap that sells what
 * it bought straight back. And the Coingecko prices
 * of both tokens: the token's from the pools answer the backtest already read, USDC's from its own main pool, as the
 * swap card prices a trade. Never rejects: a failed read is the reason the page shows. Demo mode reads no quote.
 */
export async function readQuoteLeg(args: QuoteLegArgs): Promise<QuoteLeg> {
  const { rule, pool, token, config, now } = args;
  if (config.demoMode) return notRead(DEMO_MODE);
  let usdc;
  try {
    usdc = await usdcPrice(config);
  } catch {
    return notRead("Coingecko did not answer with the price of USDC.");
  }
  if (usdc.priceUsd === null) return notRead("Coingecko has no price for USDC in its main pool.");
  const side = tokenSide(pool, token.address) === "quote" ? pool.quoteToken : pool.baseToken;
  const plan = planQuote(
    rule.side,
    rule.sizeUsd,
    {
      mint: token.address,
      symbol: token.symbol,
      decimals: side.decimals,
      poolPriceUsd: tokenPriceUsd(pool, token.address),
      pricing: await args.pricing,
    },
    { mint: USDC.mint, symbol: USDC.symbol, decimals: USDC.decimals, priceUsd: usdc.priceUsd },
    { tolerancePercent: config.scaledUi.unitTolerancePercent, nowSeconds: Math.floor(now.getTime() / MS_PER_SECOND) },
  );
  if ("reason" in plan) return notRead(plan.reason);
  let quote;
  try {
    quote = await fetchQuote({ inputMint: plan.input.mint, outputMint: plan.output.mint, amount: plan.amount });
  } catch (error) {
    return notRead(`Jupiter gave no quote: ${toJupiterFailure(error).body.message}`);
  }
  const [sized, networkFee] = await Promise.all([
    readSizedQuotes(plan, quote, rule.sizeUsd, config.quoteReferenceUsd),
    networkFeeEstimate(quote, config),
  ]);
  const readAt = new Date();
  const read = times([args.poolsReadAt, usdc.readAt]);
  return {
    status: "read",
    input: plan.input,
    output: plan.output,
    quote,
    sized,
    pricePool: { address: pool.address, name: pool.name },
    networkFee,
    quoteProvenance: quoteProvenance(readAt),
    pricesProvenance: await coingeckoProvenance(
      config,
      PRICES_SOURCE,
      now,
      read.length === 0 ? null : new Date(Math.min(...read)),
      read.length === 0 ? null : new Date(Math.max(...read)),
    ),
  };
}

/**
 * The three quotes beside the entry's that measure each swap's cost from Jupiter alone: the entry pair at a reference
 * size, and the exit pair (selling what the entry bought) at size and at a reference size. Null when one fails: the
 * one-way cost against Coingecko's prices is used then.
 */
async function readSizedQuotes(
  plan: { input: QuotedToken; output: QuotedToken; amount: string },
  quote: JupiterQuote,
  sizeUsd: string,
  referenceUsd: string,
): Promise<NonNullable<Extract<QuoteLeg, { status: "read" }>["sized"]> | null> {
  const back = { inputMint: plan.output.mint, outputMint: plan.input.mint };
  try {
    const [entryReference, exitSize, exitReference] = await Promise.all([
      fetchQuote({
        inputMint: plan.input.mint,
        outputMint: plan.output.mint,
        amount: referenceAmount(plan.amount, sizeUsd, referenceUsd),
      }),
      fetchQuote({ ...back, amount: quote.outAmount }),
      fetchQuote({ ...back, amount: referenceAmount(quote.outAmount, sizeUsd, referenceUsd) }),
    ]);
    return { referenceUsd, entryReference, exitSize, exitReference };
  } catch {
    return null;
  }
}

/** The check of the answer: the quote's figures held against the estimate, with the backtest's network fee. */
export function quoteCheckOf(
  rule: Rule,
  leg: QuoteLeg,
  estimate: CostEstimate,
  cost: FeeParams,
  repeatBps: string,
): QuoteCheck {
  const base = { side: rule.side, sizeUsd: rule.sizeUsd };
  const fallback = { ...base, estimatePerLegBps: estimatePerLegBps(estimate) };
  if (leg.status === "not_read") return { ...fallback, quote: leg };
  const figures = quoteFigures(rule.side, leg.quote, leg, cost);
  if (figures === null) return { ...fallback, quote: notRead("The quote's amounts could not be priced.") };
  const { input, output, pricePool, quoteProvenance: quoteRead, pricesProvenance } = leg;
  const sized =
    leg.sized === null
      ? null
      : {
          referenceUsd: leg.sized.referenceUsd,
          entry: sizedSwapOf(leg.quote, leg.sized.entryReference),
          exit: sizedSwapOf(leg.sized.exitSize, leg.sized.exitReference),
        };
  const { oneWay, ...entryQuote } = figures;
  return {
    ...base,
    estimatePerLegBps: null,
    quote: {
      status: "read",
      input,
      output,
      pricePool,
      ...entryQuote,
      cost: tradeCostOf(figures, sized, repeatBps),
      sized,
      oneWay: sized === null ? oneWay : null,
      quoteProvenance: quoteRead,
      pricesProvenance,
    },
  };
}
