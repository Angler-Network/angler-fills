import { getApiJson } from "@/lib/api/read-json";
import { guardInputsSchema, guardUrl } from "@/lib/headline/arm/api";
import { runGuard, type GuardResult } from "@/lib/headline/arm/guard";
import type { GuardEvidence } from "@/lib/headline/edge";
import { sizeToBaseUnits, USD_PAR } from "@/lib/headline/arm/size";
import type { Rule } from "@/lib/headline/types";
import type { JupiterQuote } from "@/lib/jupiter/schema";
import type { Provenance } from "@/lib/provenance";
import { USDC } from "@/lib/solana/tokens";
import { loadQuote } from "@/lib/swap/load-quote";

export type Evaluation = {
  guard: GuardResult;
  /** Null when no quote was asked for: the USDC price is missing and the size cannot be set. */
  quote: JupiterQuote | null;
  /** Client time just before the quote was requested: a quote carries no time of its own, and it is at least this old. */
  quotedAt: number;
  /** Coingecko's USD price of the paying token, which turned the rule's USD size into its amount. Null: counted at par. */
  payPriceUsd: string | null;
  poolName: string | null;
  solPriceUsd: string | null;
  /** Where and when the pool and the prices of the guard were read. */
  inputsProvenance: Provenance;
  /** Where and when the quote was read. Null when no quote was asked for. */
  quoteProvenance: Provenance | null;
};

const READ_FAILED = "Could not read the market data for the guard.";
const UNREADABLE = "The market data for the guard came back in a format this app does not understand.";

/**
 * What a match does before anything is signed: reads the pool and the prices (one route), gets a real Jupiter quote for the
 * rule's size in USDC through our own route, and runs the guard on all of it, with the median move that the rule's backtest measured. Outside demo mode a missing USDC price asks
 * for no quote (the size cannot be set) and the guard blocks on it. Throws when a read fails: with no answer from the
 * guard nothing is traded.
 */
export async function evaluateTrigger(
  rule: Rule,
  edge: GuardEvidence,
  demoMode: boolean,
  signal: AbortSignal,
): Promise<Evaluation> {
  const inputs = await getApiJson(guardUrl(rule.token), guardInputsSchema, signal, {
    failed: READ_FAILED,
    unreadable: UNREADABLE,
  });
  const costPool = inputs.costPool ?? inputs.pool;
  const guardInput = {
    rule,
    pool: costPool && { address: costPool.address, liquidityUsd: costPool.reserveInUsd },
    networkFeeLamports: inputs.networkFeeLamports,
    solPriceUsd: inputs.solPriceUsd,
    payPriceUsd: inputs.payPriceUsd,
    edge,
    quotedImpactFloor: edge.quotedImpact,
    allowMissingPrices: demoMode,
    thinShare: inputs.thinLiquidityTradeShare,
  };
  const common = {
    payPriceUsd: inputs.payPriceUsd,
    poolName: inputs.pool?.name ?? null,
    solPriceUsd: inputs.solPriceUsd,
    inputsProvenance: inputs.provenance,
  };
  if (inputs.payPriceUsd === null && !demoMode) {
    return {
      ...common,
      guard: runGuard({ ...guardInput, quotePriceImpact: null }),
      quote: null,
      quoteProvenance: null,
      quotedAt: Date.now(),
    };
  }
  const amount = sizeToBaseUnits(rule.sizeUsd, inputs.payPriceUsd ?? USD_PAR, USDC.decimals);
  if (amount === null) throw new Error("The size of the trade is too small to buy with USDC.");
  // Stamped before the request: the quote is at least this old when it arrives.
  const quotedAt = Date.now();
  const { quote, provenance } = await loadQuote(
    { inputMint: USDC.mint, outputMint: rule.token, amount, slippageBps: null },
    signal,
  );
  return {
    ...common,
    guard: runGuard({ ...guardInput, quotePriceImpact: quote.priceImpactPct }),
    quote,
    quoteProvenance: provenance,
    quotedAt,
  };
}
