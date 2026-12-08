import { z } from "zod";
import { readApiJson } from "@/lib/api/read-json";
import { guardInputsSchema, guardUrl } from "@/lib/headline/arm/api";
import { runGuard, type GuardResult } from "@/lib/headline/arm/guard";
import { sizeToBaseUnits, USD_PAR } from "@/lib/headline/arm/size";
import type { Rule } from "@/lib/headline/types";
import type { JupiterQuote } from "@/lib/jupiter/schema";
import { USDC } from "@/lib/solana/tokens";
import { loadQuote } from "./use-swap-quote";

export type Evaluation = {
  guard: GuardResult;
  quote: JupiterQuote;
  /** Client time the quote arrived: a quote carries no time of its own. */
  quotedAt: number;
  /** Coingecko's USD price of the paying token, which turned the rule's USD size into its amount. Null: counted at par. */
  payPriceUsd: string | null;
  poolName: string | null;
  solPriceUsd: string | null;
};

const READ_FAILED = "Could not read the market data for the guard.";
const UNREADABLE = "The market data for the guard came back in a format this app does not understand.";

async function readRoute<T>(url: string, schema: z.ZodType<T>, signal: AbortSignal): Promise<T> {
  const parsed = schema.safeParse(await readApiJson(await fetch(url, { signal }), READ_FAILED));
  if (!parsed.success) throw new Error(UNREADABLE);
  return parsed.data;
}

/**
 * What a match does before anything is signed: reads the pool and the prices (one route), gets a real Jupiter quote for the rule's
 * size in USDC through our own route, and runs the guard on all of it. Throws when any part cannot be read: with no
 * answer from the guard nothing is traded.
 */
export async function evaluateTrigger(rule: Rule, signal: AbortSignal): Promise<Evaluation> {
  const inputs = await readRoute(guardUrl(rule.token), guardInputsSchema, signal);
  const amount = sizeToBaseUnits(rule.sizeUsd, inputs.payPriceUsd ?? USD_PAR, USDC.decimals);
  if (amount === null) throw new Error("The size of the trade is too small to buy with USDC.");
  const quote = await loadQuote({ inputMint: USDC.mint, outputMint: rule.token, amount, slippageBps: null }, signal);
  const guard = runGuard({
    rule,
    pool: inputs.pool && { address: inputs.pool.address, liquidityUsd: inputs.pool.reserveInUsd },
    networkFeeLamports: inputs.networkFeeLamports,
    solPriceUsd: inputs.solPriceUsd,
    thinShare: inputs.thinLiquidityTradeShare,
    quotePriceImpact: quote.priceImpactPct,
  });
  return {
    guard,
    quote,
    quotedAt: Date.now(),
    payPriceUsd: inputs.payPriceUsd,
    poolName: inputs.pool?.name ?? null,
    solPriceUsd: inputs.solPriceUsd,
  };
}
