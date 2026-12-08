import "server-only";
import type { AppConfig } from "@/lib/config";
import { fetchLookupTables } from "./lookup-tables";
import { MAX_COMPUTE_UNITS, MAX_LOADED_BYTES, computeUnitLimit, loadedBytesLimit, priorityPrice } from "./limits";
import { recentPriorityFees } from "./priority-fees";
import { SwapRefusal, decompileSwap, lookupTablesOf, readSwap, withBudget, writableAccounts } from "./rebuild";
import type { TransactionBudget } from "./rebuild";
import { simulateSwap } from "./simulate";

type PrepareConfig = Pick<AppConfig, "solanaRpcUrl" | "upstreamTimeoutMs" | "swap">;

const NOT_MEASURED = "The network did not say what the swap needs, so its limits cannot be set.";

export type PreparedSwap =
  | {
      ok: true;
      /** The bytes the wallet is asked to sign, simulated as they are. */
      transaction: string;
      /** What the swap used when the limits were measured, and the limits and price it carries. */
      measured: { unitsConsumed: number; loadedAccountsDataSize: number | null };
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

    const probe = withBudget(message, tables, { computeUnits: MAX_COMPUTE_UNITS, loadedBytes: MAX_LOADED_BYTES });
    const [measured, fees] = await Promise.all([
      simulateSwap(probe, config),
      recentPriorityFees(writableAccounts(message), config),
    ]);
    if (!measured.ok) return measured;
    if (measured.unitsConsumed === null) return { ok: false, reason: NOT_MEASURED };

    const { computeUnits, loadedBytes, priority } = config.swap.budget;
    const units = computeUnitLimit(measured.unitsConsumed, computeUnits);
    const budget = {
      computeUnits: units,
      loadedBytes: loadedBytesLimit(measured.loadedAccountsDataSize, loadedBytes),
      microLamports: priorityPrice(fees, units, priority),
    };
    const transaction = withBudget(message, tables, budget);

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
