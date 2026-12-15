import "server-only";
import type { AppConfig } from "@/lib/config/config";
import type { JupiterQuote } from "@/lib/jupiter/schema";
import { TtlCache } from "@/lib/shared/async/ttl-cache";
import { priorityPrice } from "../limits";
import { recentPriorityFees } from "../transaction/priority-fees";
import type { NetworkFeeEstimate } from "./fee-estimate-schema";

type FeeConfig = Pick<
  AppConfig,
  "solanaRpcUrl" | "upstreamTimeoutMs" | "networkFeeEstimateLamports" | "swap" | "quoteShareSeconds"
>;

const MICRO_LAMPORTS_PER_LAMPORT = 1_000_000n;
const MS_PER_SECOND = 1000;
const MAX_KEPT = 200;

let kept: TtlCache<number[]> | null = null;

/**
 * Recent fees change with every slot, so they are kept only as long as a quote is shared (`QUOTE_SHARE_SECONDS`): the
 * quotes of one card read share one fee read, and the next quote reads the fees again.
 */
function feesOf(accounts: string[], config: FeeConfig): Promise<number[]> {
  kept ??= new TtlCache(config.quoteShareSeconds * MS_PER_SECOND, 0, MAX_KEPT);
  return kept.get([...accounts].sort().join(","), () => recentPriorityFees(accounts, config));
}

/**
 * The network fee the swap of this quote will pay, priced as the swap build prices it (`prepareSwap`): the base fee,
 * and a priority fee of the compute unit price (`priorityPrice`, the percentile of the recent fees on the route's pool
 * accounts) times the unit limit the build starts from, `SWAP_COMPUTE_MIN_UNITS`. A route the simulation finds heavier
 * gets a higher limit when it is built, so for it this is the least the priority fee will be.
 */
export async function networkFeeEstimate(quote: JupiterQuote, config: FeeConfig): Promise<NetworkFeeEstimate> {
  const accounts = [
    ...new Set(
      quote.routePlan.flatMap((leg) => (typeof leg.swapInfo.ammKey === "string" ? [leg.swapInfo.ammKey] : [])),
    ),
  ];
  const fees = accounts.length === 0 ? [] : await feesOf(accounts, config);
  const units = config.swap.budget.computeUnits.minUnits;
  const microLamports = priorityPrice(fees, units, config.swap.budget.priority);
  const priorityLamports = Number((microLamports * BigInt(units)) / MICRO_LAMPORTS_PER_LAMPORT);
  return {
    baseLamports: config.networkFeeEstimateLamports,
    priorityLamports,
    lamports: config.networkFeeEstimateLamports + priorityLamports,
    units,
    microLamports: Number(microLamports),
  };
}
