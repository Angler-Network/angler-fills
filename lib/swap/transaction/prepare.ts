import "server-only";
import type { AppConfig } from "@/lib/config/config";
import { fetchLookupTables } from "./lookup-tables";
import { MAX_COMPUTE_UNITS, MAX_LOADED_BYTES, computeUnitLimit, loadedBytesLimit, priorityPrice } from "../limits";
import { recentPriorityFees } from "./priority-fees";
import {
  SwapRefusal,
  decompileSwap,
  ensureRoomForWallet,
  lookupTablesOf,
  readSwap,
  withBudget,
  writableAccounts,
} from "./rebuild";
import type { TransactionBudget } from "./rebuild";
import { simulateSwap } from "./simulate";

type PrepareConfig = Pick<AppConfig, "solanaRpcUrl" | "upstreamTimeoutMs" | "swap">;

export type PreparedSwap =
  | {
      ok: true;
      /** The bytes the wallet is asked to sign, simulated as they are. */
      transaction: string;
      /** What the swap used when the limits were measured, and the limits and price it carries. */
      measured: { unitsConsumed: number | null; loadedAccountsDataSize: number | null };
      budget: Required<TransactionBudget>;
    }
  | { ok: false; reason: string };

/**
 * Jupiter's transaction with limits and a price of our own, simulated before the wallet sees it. The first simulation
 * runs at the ceilings and measures what the swap uses; the limits are that plus room for the wallet's own
 * instructions, the price comes from the recent fees on the writable accounts, and the second simulation runs on the
 * final bytes. A swap that fails either one is refused here with the program's reason, so the wallet is never asked.
 */
export async function prepareSwap(
  jupiterTransactionBase64: string,
  taker: string,
  config: PrepareConfig,
): Promise<PreparedSwap> {
  try {
    const compiled = readSwap(jupiterTransactionBase64, taker);
    const tables = await fetchLookupTables(lookupTablesOf(compiled), config);
    const message = decompileSwap(compiled, tables);

    const { computeUnits, loadedBytes, priority, sizeMarginBytes } = config.swap.budget;
    const probe = withBudget(message, tables, { computeUnits: MAX_COMPUTE_UNITS, loadedBytes: MAX_LOADED_BYTES });
    ensureRoomForWallet(probe, sizeMarginBytes);
    const [measured, fees] = await Promise.all([
      simulateSwap(probe, config),
      recentPriorityFees(writableAccounts(message), config),
    ]);
    if (!measured.ok) return measured;
    // An RPC that does not report the units leaves the minimum limit; the simulation of the final bytes still refuses a swap that needs more.
    if (measured.unitsConsumed === null) {
      console.warn("swap simulation reported no compute units; the minimum limit is used");
    }
    const units =
      measured.unitsConsumed === null ? computeUnits.minUnits : computeUnitLimit(measured.unitsConsumed, computeUnits);
    const budget = {
      computeUnits: units,
      loadedBytes: loadedBytesLimit(measured.loadedAccountsDataSize, loadedBytes),
      microLamports: priorityPrice(fees, units, priority),
    };
    const transaction = withBudget(message, tables, budget);
    ensureRoomForWallet(transaction, sizeMarginBytes);

    const final = await simulateSwap(transaction, config);
    if (!final.ok) return final;
    return {
      ok: true,
      transaction,
      measured: { unitsConsumed: measured.unitsConsumed, loadedAccountsDataSize: measured.loadedAccountsDataSize },
      budget,
    };
  } catch (error) {
    if (error instanceof SwapRefusal) return { ok: false, reason: error.message };
    throw error;
  }
}
