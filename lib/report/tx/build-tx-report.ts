import "server-only";
import { fromBaseUnits } from "@/lib/shared/base-units";
import { collectReadTime } from "@/lib/coingecko/read-time";
import { type AppConfig, getConfig } from "@/lib/config/config";
import type { NetworkFeeRead } from "@/lib/solana/transaction/network-fee-read";
import type { TransactionFacts } from "@/lib/solana/transaction/transaction-facts";
import { type FeeReadBudget, readNetworkFee } from "@/lib/solana/transaction/transaction-fee";
import { getSellTokens, SOL_DECIMALS } from "@/lib/solana/tokens";
import { tokenPools } from "@/lib/coingecko/endpoints/token-pools";
import { tokenSymbols } from "../ingest/build-report";
import { reportProvenance } from "../ingest/report-provenance";
import { reportSources } from "../ingest/report-sources";
import { networkFeePartsOf } from "../ingest/swap-mapper";
import { createReadCache, type ReadCache } from "../ingest/cache/request-cache";
import { readScaledMints } from "../ingest/solana/scaled-mints";
import { computeSwapCost } from "../../shared/market/swap-cost";
import type { SolPool, Swap } from "../types";
import { type Leg, signerSwap } from "./signer-swap";
import { readTxMarket } from "./tx-market";
import type { TxReport, TxSwapOutcome } from "./tx-report-schema";

/** The transaction could not be had: the RPC does not know it (`not_found`), or did not serve the read (`rpc_failed`). */
export class TxReadError extends Error {
  constructor(readonly kind: "not_found" | "rpc_failed") {
    super(`transaction read: ${kind}`);
  }
}

const amountOf = (leg: Leg) => ({ address: leg.mint, amount: fromBaseUnits(String(leg.units), leg.decimals) });

type Priced = { outcome: TxReport["outcome"]; solPool: SolPool | null; symbols: Record<string, string> };

type Read = Extract<NetworkFeeRead, { status: "read" }>;

/** The cost of the signer's swap, as the wallet report prices a swap, or why there is none. */
async function pricingOf(
  base: Omit<TxSwapOutcome, "pools" | "pricing">,
  context: { signature: string; facts: TransactionFacts; read: Read; budget: FeeReadBudget; now: Date },
  config: AppConfig,
  cache: ReadCache,
): Promise<Priced> {
  const none = { solPool: null, symbols: {} };
  const unpriced = (pricing: TxSwapOutcome["pricing"]): Priced => ({
    outcome: { ...base, pools: { sold: null, bought: null }, pricing },
    ...none,
  });
  const { blockTime } = context.facts;
  if (blockTime === null) return unpriced({ status: "no_block_time" });
  const mints = await readScaledMints([base.sold.address, base.bought.address], config, context.budget);
  const unsettled = [...mints.scaled.keys(), ...mints.notRead];
  if (unsettled.length > 0) return unpriced({ status: "unit_not_settled", mints: unsettled });

  const sides = { sold: base.sold.address, bought: base.bought.address };
  const tx = await readTxMarket(
    { signer: base.signer, signature: context.signature, blockTime, lamports: context.read.lamports, ...sides },
    config,
    cache,
    context.now,
  );
  if (!tx.listed) return unpriced({ status: "no_trade" });
  const pool = tx.pools.sold ?? tx.pools.bought;
  const swap: Swap = {
    txSignature: context.signature,
    poolAddress: pool?.address ?? "",
    dex: pool?.dex ?? "",
    timestamp: blockTime,
    sold: base.sold,
    bought: base.bought,
    executedSoldPriceUsd: null,
    executedBoughtPriceUsd: null,
    networkFeeLamports: context.read.lamports,
    networkFeeParts: networkFeePartsOf(context.read),
    networkFeeRpcLimited: false,
    networkFeeCountedOnAnotherSwap: false,
  };
  const pricing = computeSwapCost(swap, tx.market, {
    marketPriceMaxGapMinutes: config.marketPriceMaxGapMinutes,
    thinLiquidityTradeShare: config.thinLiquidityTradeShare,
    maxPriceDeviationBps: config.report.maxPriceDeviationBps,
  });
  return {
    outcome: { ...base, pools: tx.pools, pricing },
    solPool: tx.market.solPool,
    symbols: tokenSymbols([tx.market]),
  };
}

async function outcomeOf(
  signature: string,
  read: Read,
  facts: TransactionFacts,
  budget: FeeReadBudget,
  config: AppConfig,
  now: Date,
): Promise<Priced> {
  const none = { solPool: null, symbols: {} };
  if (facts.failed) return { outcome: { kind: "failed" }, ...none };
  const swap = signerSwap(facts, read.tokenChanges, config.solMint);
  if (swap.kind === "not_swap") {
    const changes = swap.changes.map(({ owner, mint, units, decimals }) => ({
      owner,
      address: mint,
      amount: fromBaseUnits(String(units), decimals),
    }));
    return { outcome: { kind: "not_swap", changes }, ...none };
  }
  const base = {
    kind: "swap",
    signer: swap.signer,
    signerPaidFee: swap.feePayer,
    sold: amountOf(swap.sold),
    bought: amountOf(swap.bought),
    otherSol: swap.otherSolLamports === 0n ? null : fromBaseUnits(String(swap.otherSolLamports), SOL_DECIMALS),
  } as const;
  const cache = createReadCache(config.report.maxCoingeckoCalls);
  return pricingOf(base, { signature, facts, read, budget, now }, config, cache);
}

/**
 * The execution report of one transaction: what its signer swapped, from the balance changes of the transaction, and
 * what that cost against the Coingecko minute price of each side, with the wallet report's own functions.
 */
export async function buildTxReport(
  signature: string,
  config: AppConfig = getConfig(),
  now: Date = new Date(),
): Promise<TxReport> {
  const budget: FeeReadBudget = { deadlineMs: Date.now() + config.solanaRpc.readBudgetMs, exhausted: false };
  const read = await readNetworkFee(signature, config, { budget });
  if (read.status === "not_read") throw new TxReadError("not_found");
  if (read.status === "rpc_limited" || read.facts === undefined) {
    throw new TxReadError("rpc_failed");
  }
  const facts = read.facts;
  const { value, upstreamReadAt, newestReadAt } = await collectReadTime(() =>
    outcomeOf(signature, read, facts, budget, config, now),
  );
  const provenance = await reportProvenance(config, now, {
    coingecko: upstreamReadAt,
    coingeckoNewest: newestReadAt,
    solana: read.readAt === undefined ? null : new Date(read.readAt),
  });
  const sources = reportSources(config, value.solPool === null ? [] : [value.solPool]);
  const parts = networkFeePartsOf(read);
  // The tokens the app itself trades (SOL, USDC) are named even when Coingecko lists no pool of the swap.
  const known: Record<string, string> = {
    ...Object.fromEntries(getSellTokens(config.solMint).map((token) => [token.mint, token.symbol])),
    ...value.symbols,
  };
  return {
    signature,
    network: config.coingecko.network,
    mode: config.demoMode ? "demo" : "live",
    blockTime: facts.blockTime,
    feePayer: facts.signers[0] ?? "",
    signatureCount: read.signatureCount,
    networkFee: {
      lamports: read.lamports,
      baseLamports: parts?.baseLamports ?? null,
      priorityLamports: parts?.priorityLamports ?? null,
    },
    costLevels: config.swap.costLevels,
    tokenSymbols: {
      ...known,
      ...(await symbolsOf(
        sidesOf(value.outcome).filter((mint) => !(mint in known)),
        config,
      )),
    },
    provenance: { coingecko: provenance.coingecko, solana: provenance.solana },
    sources: {
      marketPrice: {
        ...sources.marketPrice,
        note: "Minute candles of the pool of the transaction's trade out of the token paid, and of its trade into the token received, as CoinGecko lists the signer's trades. Close of the last full minute before the swap.",
      },
      solPrice: sources.solPrice,
      networkFee: sources.networkFee,
      poolLiquidity: sources.poolLiquidity,
    },
    outcome: value.outcome,
  };
}

/** The two mints of a swap; none for any other outcome. */
function sidesOf(outcome: TxReport["outcome"]): string[] {
  return outcome.kind === "swap" ? [outcome.sold.address, outcome.bought.address] : [];
}

/**
 * The symbol of a swap's token that no pool of its trades named: from the token's own pools on Coingecko, kept in the
 * Coingecko cache. A token Coingecko does not list stays unnamed and the page shows its short address.
 */
async function symbolsOf(mints: string[], config: AppConfig): Promise<Record<string, string>> {
  const named = await Promise.all(
    mints.map(async (mint): Promise<[string, string][]> => {
      try {
        const pools = await tokenPools({ tokenAddress: mint }, config);
        const token = pools.flatMap((pool) => [pool.baseToken, pool.quoteToken]).find((side) => side.address === mint);
        return token !== undefined && token.symbol !== "" && token.symbol !== mint ? [[mint, token.symbol]] : [];
      } catch {
        return [];
      }
    }),
  );
  return Object.fromEntries(named.flat());
}
