import { getApiJson } from "@/lib/api/read-json";
import { guardInputsSchema, guardUrl } from "@/lib/headline/arm/api";
import { runGuard, type GuardResult } from "@/lib/headline/arm/trigger/guard";
import type { GuardEvidence } from "@/lib/headline/engine/edge";
import { sizeToBaseUnits, USD_PAR } from "@/lib/headline/arm/trigger/size";
import type { Rule } from "@/lib/headline/types";
import type { JupiterQuote } from "@/lib/jupiter/schema";
import type { Provenance } from "@/lib/shared/provenance";
import { USDC } from "@/lib/solana/tokens";
import { loadQuote } from "@/lib/swap/quote/load-quote";
import { referenceAmount, roundTripShares } from "@/lib/jupiter/quoted-cost";
import { poolLabel } from "@/lib/headline/view/backtest/pool-label";

export type Evaluation = {
  guard: GuardResult;
  /** Null when no quote was asked for: the USDC price is missing and the size cannot be set. */
  quote: JupiterQuote | null;
  /** Client time just before the quote was requested: a quote carries no time of its own, and it is at least this old. */
  quotedAt: number;
  /** Coingecko's USD price of the paying token, which turned the rule's USD size into its amount. Null: counted at par. */
  payPriceUsd: string | null;
  /** The pool whose liquidity the guard measured the cost and the thin share on ("JUP / SOL on Meteora"). Null: no pool. */
  costPoolName: string | null;
  solPriceUsd: string | null;
  /** Where and when the pool and the prices of the guard were read. */
  inputsProvenance: Provenance;
  /** Where and when the quote was read. Null when no quote was asked for. */
  quoteProvenance: Provenance | null;
};

/**
 * The share each swap of the trade costs, from Jupiter alone: the entry pair at a reference size, and the exit pair
 * (selling what the entry buys) at size and at a reference size, beside the entry quote already read. Each swap pays
 * its share of the direct round trip (`roundTripShares`), the route's fees included, as the backtest's trades do. Null when one of
 * them fails: the guard then prices with the entry quote's own impact.
 */
async function measureShares(
  rule: Rule,
  quote: JupiterQuote,
  referenceUsd: string,
  signal: AbortSignal,
): Promise<{ entry: string; exit: string } | null> {
  const ask = (inputMint: string, outputMint: string, amount: string) =>
    loadQuote({ inputMint, outputMint, amount, slippageBps: null }, signal).then((answer) => answer.quote);
  try {
    const [entryReference, exitSize, exitReference] = await Promise.all([
      ask(quote.inputMint, quote.outputMint, referenceAmount(quote.inAmount, rule.sizeUsd, referenceUsd)),
      ask(quote.outputMint, quote.inputMint, quote.outAmount),
      ask(quote.outputMint, quote.inputMint, referenceAmount(quote.outAmount, rule.sizeUsd, referenceUsd)),
    ]);
    const { entry, exit } = roundTripShares(
      { size: quote, reference: entryReference },
      { size: exitSize, reference: exitReference },
    );
    return { entry, exit };
  } catch {
    return null;
  }
}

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
    allowMissingPrices: demoMode,
    thinShare: inputs.thinLiquidityTradeShare,
  };
  const common = {
    payPriceUsd: inputs.payPriceUsd,
    costPoolName: costPool === null ? null : poolLabel(costPool),
    solPriceUsd: inputs.solPriceUsd,
    inputsProvenance: inputs.provenance,
  };
  if (inputs.payPriceUsd === null && !demoMode) {
    return {
      ...common,
      guard: runGuard({ ...guardInput, quotePriceImpact: null, measured: null }),
      quote: null,
      quoteProvenance: null,
      quotedAt: Date.now(),
    };
  }
  const amount = sizeToBaseUnits(rule.sizeUsd, inputs.payPriceUsd ?? USD_PAR, USDC.decimals);
  if (amount === null) throw new Error("The size of the trade is too small to buy with USDC.");
  // Stamped before the request: the quote is at least this old when it arrives.
  const quotedAt = Date.now();
  const { quote, provenance, networkFee } = await loadQuote(
    { inputMint: USDC.mint, outputMint: rule.token, amount, slippageBps: null },
    signal,
  );
  const measured = await measureShares(rule, quote, inputs.quoteReferenceUsd, signal);
  return {
    ...common,
    // The fee the swap of this quote is expected to pay, priority included, as the swap card counts it.
    guard: runGuard({
      ...guardInput,
      networkFeeLamports: networkFee.lamports,
      quotePriceImpact: quote.priceImpactPct,
      measured,
    }),
    quote,
    quoteProvenance: provenance,
    quotedAt,
  };
}
