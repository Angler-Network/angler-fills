import "server-only";
import { z } from "zod";
import type { AppConfig } from "@/lib/config";
import { rpcCall } from "@/lib/solana/rpc";
import { describeTransactionError, transactionErrorSchema } from "./transaction-error";

const simulationSchema = z.object({
  value: z.object({
    err: transactionErrorSchema.nullable(),
    logs: z.array(z.string()).nullable(),
    unitsConsumed: z.number().optional(),
  }),
});

/**
 * The commitment of the simulation and of the preflight, whatever level a swap must reach to count as confirmed: a wallet
 * funded seconds ago is at `confirmed` before it is at `finalized`, and must not be refused for it.
 */
export const PREFLIGHT_COMMITMENT = "confirmed";

export type Simulation = { ok: true } | { ok: false; reason: string };

/**
 * Runs the exact bytes the wallet will be asked to sign on our RPC. The signature is not checked and the blockhash
 * is replaced, so a transaction nobody signed yet can run: the answer is a go or no-go, not a fill.
 */
export async function simulateSwap(
  transactionBase64: string,
  config: Pick<AppConfig, "solanaRpcUrl" | "upstreamTimeoutMs">,
): Promise<Simulation> {
  const { value } = await rpcCall(
    "simulateTransaction",
    [
      transactionBase64,
      { encoding: "base64", sigVerify: false, replaceRecentBlockhash: true, commitment: PREFLIGHT_COMMITMENT },
    ],
    simulationSchema,
    config,
  );
  if (value.err === null) return { ok: true };
  return { ok: false, reason: describeTransactionError(value.err, value.logs) };
}
