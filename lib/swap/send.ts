import "server-only";
import { setTimeout as sleep } from "node:timers/promises";
import { getBase64Encoder, getSignatureFromTransaction, getTransactionDecoder } from "@solana/kit";
import { z } from "zod";
import type { AppConfig } from "@/lib/config";
import { RpcError, rpcCall } from "@/lib/solana/rpc";
import { describeTransactionError, transactionErrorSchema } from "./transaction-error";

type SendConfig = Pick<AppConfig, "solanaRpcUrl" | "upstreamTimeoutMs" | "swap">;

/** A swap the server could not land. `status` is the HTTP status of the answer; `signature` is the one to look up, when the bytes had one. */
export class SwapSendError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly signature?: string,
  ) {
    super(message);
  }
}

const UNCERTAIN =
  "The network did not answer in time, so it is not known whether the swap was sent. Check the signature before you try again.";
const NOT_CONFIRMED =
  "The swap was sent but is not confirmed yet. It may still land. Check the signature before you try again.";

const PREFLIGHT_FAILED = -32002;
const RANK = { processed: 0, confirmed: 1, finalized: 2 } as const;

const preflightDataSchema = z.object({
  err: transactionErrorSchema,
  logs: z.array(z.string()).nullish(),
});

const statusSchema = z.object({
  value: z.array(
    z
      .object({
        confirmationStatus: z.enum(["processed", "confirmed", "finalized"]).nullish(),
        err: transactionErrorSchema.nullable(),
      })
      .nullable(),
  ),
});

/** The first signature of the signed transaction: the fee payer's, and the id the explorer knows it by. */
function signatureOf(signedBase64: string): string {
  try {
    return getSignatureFromTransaction(getTransactionDecoder().decode(getBase64Encoder().encode(signedBase64)));
  } catch {
    throw new SwapSendError("The signed transaction could not be read, or it carries no signature.", 400);
  }
}

async function broadcast(signedBase64: string, signature: string, config: SendConfig): Promise<void> {
  try {
    await rpcCall(
      "sendTransaction",
      [signedBase64, { encoding: "base64", skipPreflight: false, preflightCommitment: config.swap.commitment }],
      z.string(),
      config,
    );
  } catch (error) {
    if (!(error instanceof RpcError)) throw new SwapSendError(UNCERTAIN, 504, signature);
    const preflight = error.code === PREFLIGHT_FAILED ? preflightDataSchema.safeParse(error.data) : undefined;
    if (preflight?.success) {
      const reason = describeTransactionError(preflight.data.err, preflight.data.logs ?? null);
      throw new SwapSendError(`${reason} The transaction was not sent.`, 422, signature);
    }
    throw new SwapSendError("The network did not accept the transaction. It was not sent.", 502, signature);
  }
}

async function readStatus(signature: string, config: SendConfig) {
  const { value } = await rpcCall("getSignatureStatuses", [[signature]], statusSchema, config).catch(() => ({
    value: [],
  }));
  return value[0] ?? null;
}

async function confirm(signature: string, config: SendConfig): Promise<void> {
  const deadline = Date.now() + config.swap.confirm.timeoutSeconds * 1000;
  for (;;) {
    const status = await readStatus(signature, config);
    if (status?.err) {
      throw new SwapSendError(
        `${describeTransactionError(status.err, null)} The swap failed on the network.`,
        422,
        signature,
      );
    }
    if (status?.confirmationStatus && RANK[status.confirmationStatus] >= RANK[config.swap.commitment]) return;
    if (Date.now() >= deadline) throw new SwapSendError(NOT_CONFIRMED, 504, signature);
    await sleep(config.swap.confirm.pollMs);
  }
}

/**
 * Sends the transaction the wallet signed, byte for byte, through our RPC with the preflight on, and waits until it
 * reaches the configured commitment. Returns the signature. Phantom may add instructions of its own before it signs, so the
 * bytes are not compared with the ones we built.
 */
export async function sendSignedSwap(signedBase64: string, config: SendConfig): Promise<string> {
  const signature = signatureOf(signedBase64);
  await broadcast(signedBase64, signature, config);
  await confirm(signature, config);
  return signature;
}
