import type { SwapBudgetSettings } from "./env";

/** Solana's ceiling for the compute units of one transaction. The measuring simulation runs at it. */
export const MAX_COMPUTE_UNITS = 1_400_000;
/** Solana's ceiling for the account data one transaction may load. */
export const MAX_LOADED_BYTES = 64 * 1024 * 1024;
/** The most a transaction may weigh: one network packet (protocol constant). */
export const MAX_TRANSACTION_BYTES = 1232;
/** `getRecentPrioritizationFees` takes at most this many accounts. */
export const MAX_FEE_ACCOUNTS = 128;

const PERCENT = 100;
export const MICRO_LAMPORTS_PER_LAMPORT = 1_000_000n;

/** The compute unit limit: what the simulation used, plus the margin, between the floor and the ceiling. */
export function computeUnitLimit(used: number, settings: SwapBudgetSettings["computeUnits"]): number {
  const withMargin = Math.ceil((used * (PERCENT + settings.marginPercent)) / PERCENT) + settings.marginUnits;
  return Math.min(MAX_COMPUTE_UNITS, Math.max(settings.minUnits, withMargin));
}

/**
 * The loaded account data limit. A simulation that did not report the size leaves the ceiling, which is what the
 * runtime applies when no limit is set: the limit is then explicit, and it cannot refuse the swap.
 */
export function loadedBytesLimit(loaded: number | null, settings: SwapBudgetSettings["loadedBytes"]): number {
  if (loaded === null) return MAX_LOADED_BYTES;
  const withMargin = Math.ceil((loaded * (PERCENT + settings.marginPercent)) / PERCENT) + settings.marginBytes;
  return Math.min(MAX_LOADED_BYTES, Math.max(settings.minBytes, withMargin));
}

/** The highest compute unit price, in micro-lamports, at which `units` cost at most `maxLamports`. */
export function priorityCap(maxLamports: number, units: number): bigint {
  return (BigInt(maxLamports) * MICRO_LAMPORTS_PER_LAMPORT) / BigInt(units);
}

/**
 * The compute unit price in micro-lamports per unit: the percentile of the recent fees that were paid (a fee of zero
 * is a slot nobody competed in), at least the floor, and then cut to the cap, so `units` at that price never cost more
 * than `maxLamports`: the cap wins over the floor. A swap that pays only the base fee has been dropped on busy slots.
 */
export function priorityPrice(
  recentFees: readonly number[],
  units: number,
  settings: SwapBudgetSettings["priority"],
): bigint {
  const paid = recentFees.filter((fee) => fee > 0).sort((a, b) => a - b);
  const index = Math.min(paid.length - 1, Math.floor((paid.length * settings.percentile) / PERCENT));
  const wanted = BigInt(paid[index] ?? 0);
  const floor = BigInt(settings.minMicroLamports);
  const cap = priorityCap(settings.maxLamports, units);
  const price = wanted > floor ? wanted : floor;
  return price < cap ? price : cap;
}
