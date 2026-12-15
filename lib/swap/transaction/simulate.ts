import "server-only";
import { z } from "zod";
import type { AppConfig } from "@/lib/config/config";
import { rpcCall } from "@/lib/solana/rpc";
import { describeTransactionError, transactionErrorSchema } from "./transaction-error";

const simulationSchema = z.object({
  value: z.object({
    err: transactionErrorSchema.nullable(),
    logs: z.array(z.string()).nullable(),
    unitsConsumed: z.number().optional(),
    loadedAccountsDataSize: z.number().nullish(),
  }),
});

/**
 * The commitment of the simulation and of the preflight, whatever level a swap must reach to count as confirmed: a wallet
 * funded seconds ago is at `confirmed` before it is at `finalized`, and must not be refused for it.
 */
export const PREFLIGHT_COMMITMENT = "confirmed";

const FAILURE_LOG = /failed:|Error/;
const MAX_LOGGED_LINES = 8;

export type Simulation =
  | {
      ok: true;
      /** What the swap used. Null when the RPC did not say. */
      unitsConsumed: number | null;
      /** The account data it loaded, in bytes. Null when the RPC did not say. */
      loadedAccountsDataSize: number | null;
    }
  | { ok: false; reason: string };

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
  if (value.err !== null) {
    // The server log keeps the lines that name the failing program, so a refusal can be traced to the pool that raised it.
    const failures = (value.logs ?? []).filter((line) => FAILURE_LOG.test(line)).slice(-MAX_LOGGED_LINES);
    console.warn("swap simulation refused", JSON.stringify(value.err), failures);
    return { ok: false, reason: describeTransactionError(value.err, value.logs) };
  }
  return {
    ok: true,
    unitsConsumed: value.unitsConsumed ?? null,
    loadedAccountsDataSize: value.loadedAccountsDataSize ?? null,
  };
}
