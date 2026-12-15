import "server-only";
import { z } from "zod";
import type { AppConfig } from "@/lib/config/config";
import { rpcCall } from "@/lib/solana/rpc";
import { MAX_FEE_ACCOUNTS } from "../limits";

const feesSchema = z.array(z.object({ prioritizationFee: z.number() }));

/**
 * The fees recent transactions paid on these accounts, per compute unit. A swap without them still goes out at the floor
 * price, so an RPC that cannot say is an empty list and not a refusal.
 */
export async function recentPriorityFees(
  accounts: readonly string[],
  config: Pick<AppConfig, "solanaRpcUrl" | "upstreamTimeoutMs">,
): Promise<number[]> {
  try {
    const fees = await rpcCall(
      "getRecentPrioritizationFees",
      [accounts.slice(0, MAX_FEE_ACCOUNTS)],
      feesSchema,
      config,
    );
    return fees.map((entry) => entry.prioritizationFee);
  } catch {
    return [];
  }
}
