import "server-only";
import { setTimeout as sleep } from "node:timers/promises";
import type { AppConfig } from "@/lib/config";
import { mapLimit } from "@/lib/map-limit";
import { getMintInfo } from "@/lib/solana/mint";
import type { ScaledUi } from "@/lib/solana/scaled-ui";
import type { FeeReadBudget } from "@/lib/solana/transaction-fee";
import type { Swap } from "../types";

/** Pause before the one retry, as the transaction read has, so a rate-limited RPC has a moment to recover. */
const RETRY_DELAY_MS = 500;

export type ScaledMints = {
  /** The traded tokens that carry the scaled UI amount extension. */
  scaled: ReadonlyMap<string, ScaledUi>;
  /** The tokens whose mint could not be read, after one retry: their swaps keep Coingecko's units and say so. */
  notRead: ReadonlySet<string>;
};

export const NO_SCALED_MINTS: ScaledMints = { scaled: new Map(), notRead: new Set() };

async function readScaledUi(
  mint: string,
  config: AppConfig,
  budget: FeeReadBudget,
  retryDelayMs: number,
): Promise<ScaledUi | null | "failed"> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    // The budget is the one the transaction reads of this report share: a rate limited RPC is not hit by the rest of it.
    if (budget.exhausted || Date.now() >= budget.deadlineMs) return "failed";
    if (attempt > 0) await sleep(retryDelayMs);
    try {
      return (await getMintInfo(mint, config)).scaledUi;
    } catch {
      // Tried again once; then the mint counts as not read.
    }
  }
  budget.exhausted = true;
  return "failed";
}

/**
 * The traded tokens that carry a Token-2022 scaled UI amount extension, read from their mints. The quote assets
 * (SOL and the stablecoins) are known to have none. Each read is tried once more; a mint that still cannot be read, or
 * that the spent budget of the report did not allow to read, is listed as not read, never left out silently. Demo mode reads nothing from the network, so the recorded wallet has no
 * scaled token.
 */
export async function readScaledMints(
  swaps: readonly Swap[],
  config: AppConfig,
  budget: FeeReadBudget,
  retryDelayMs = RETRY_DELAY_MS,
): Promise<ScaledMints> {
  if (config.demoMode) return NO_SCALED_MINTS;
  const quoteAssets = new Set(config.quoteAssetAddresses);
  const mints = [...new Set(swaps.flatMap((swap) => [swap.sold.address, swap.bought.address]))].filter(
    (mint) => !quoteAssets.has(mint),
  );
  const found = await mapLimit(mints, config.report.concurrency, (mint) =>
    readScaledUi(mint, config, budget, retryDelayMs),
  );
  const scaled = new Map<string, ScaledUi>();
  const notRead = new Set<string>();
  mints.forEach((mint, index) => {
    const result = found[index];
    if (result === "failed") notRead.add(mint);
    else if (result) scaled.set(mint, result);
  });
  return { scaled, notRead };
}
