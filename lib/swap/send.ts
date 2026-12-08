import "server-only";
import { setTimeout as sleep } from "node:timers/promises";
import { getBase64Encoder } from "@solana/kit";
import { z } from "zod";
import type { AppConfig } from "@/lib/config";
import { HTTP_BAD_GATEWAY, HTTP_BAD_REQUEST, HTTP_GATEWAY_TIMEOUT, HTTP_UNPROCESSABLE_ENTITY } from "@/lib/http-status";
import { RpcError, rpcCall } from "@/lib/solana/rpc";
import { signatureOfTransaction } from "@/lib/solana/signature";
import { topLevelPrograms, unlistedPrograms } from "./programs";
import { PREFLIGHT_COMMITMENT } from "./simulate";
import { describeTransactionError, transactionErrorSchema } from "./transaction-error";
import { MS_PER_SECOND } from "@/lib/time";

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

const UNREADABLE = "The signed transaction could not be read, or it carries no signature.";
const NOT_A_SWAP = "This app sends swaps only. The transaction calls a program that is not part of one.";
const UNCERTAIN =
  "The network did not answer clearly, so the swap may have been sent. Check the signature before you try again.";
const NOT_CONFIRMED =
  "The swap was sent but is not confirmed yet. It may still land. Check the signature before you try again.";
const IMPLAUSIBLE_HEIGHT = "That last valid block height is not one a recent swap could have been built for.";
const EXPIRED = "The swap expired before it landed. It was not executed, so it is safe to try again with a new quote.";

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

type Status = z.infer<typeof statusSchema>["value"][number];

/** The config with the timeout of one call cut to what is left of the deadline, so no wait runs past it. */
function within(config: SendConfig, deadline: number): SendConfig {
  return { ...config, upstreamTimeoutMs: Math.max(1, Math.min(config.upstreamTimeoutMs, deadline - Date.now())) };
}

/** The signature of the signed bytes, once they are a transaction of a swap: nothing else is sent. */
function checkedSignature(signedBase64: string, config: SendConfig): string {
  const bytes = new Uint8Array(getBase64Encoder().encode(signedBase64));
  let signature: string;
  let programs: string[] | null;
  try {
    signature = signatureOfTransaction(bytes);
    programs = topLevelPrograms(bytes);
  } catch {
    throw new SwapSendError(UNREADABLE, HTTP_BAD_REQUEST);
  }
  if (programs === null || unlistedPrograms(programs, config.swap.allowedPrograms).length > 0) {
    throw new SwapSendError(NOT_A_SWAP, HTTP_BAD_REQUEST);
  }
  return signature;
}

/**
 * Only a failed preflight proves the transaction was not forwarded. Any other failure (an HTTP error, a timeout, an
 * answer with no code) can come after the node took it, so it is the uncertain outcome and never "not sent".
 */
async function broadcast(signedBase64: string, signature: string, config: SendConfig): Promise<void> {
  try {
    await rpcCall(
      "sendTransaction",
      [signedBase64, { encoding: "base64", skipPreflight: false, preflightCommitment: PREFLIGHT_COMMITMENT }],
      z.string(),
      config,
    );
  } catch (error) {
    const preflight =
      error instanceof RpcError && error.code === PREFLIGHT_FAILED
        ? preflightDataSchema.safeParse(error.data)
        : undefined;
    if (preflight?.success) {
      const reason = describeTransactionError(preflight.data.err, preflight.data.logs ?? null);
      throw new SwapSendError(`${reason} The transaction was not sent.`, HTTP_UNPROCESSABLE_ENTITY, signature);
    }
    throw new SwapSendError(UNCERTAIN, error instanceof RpcError ? HTTP_BAD_GATEWAY : HTTP_GATEWAY_TIMEOUT, signature);
  }
}

/** The status of the signature: null when the network has not seen it, undefined when the RPC could not say. */
async function readStatus(signature: string, config: SendConfig): Promise<Status | undefined> {
  try {
    const { value } = await rpcCall("getSignatureStatuses", [[signature]], statusSchema, config);
    return value[0] ?? null;
  } catch {
    return undefined;
  }
}

async function chainPassed(lastValidBlockHeight: number, config: SendConfig): Promise<boolean> {
  try {
    const height = await rpcCall("getBlockHeight", [{ commitment: PREFLIGHT_COMMITMENT }], z.number(), config);
    return height > lastValidBlockHeight;
  } catch {
    return false;
  }
}

/** True once the swap reached the commitment. A swap that failed on the network throws. */
function reached(status: Status | null | undefined, signature: string, config: SendConfig): boolean {
  if (status?.err) {
    const reason = describeTransactionError(status.err, null);
    throw new SwapSendError(`${reason} The swap failed on the network.`, HTTP_UNPROCESSABLE_ENTITY, signature);
  }
  return status?.confirmationStatus != null && RANK[status.confirmationStatus] >= RANK[config.swap.commitment];
}

async function confirm(signature: string, lastValidBlockHeight: number, deadline: number, config: SendConfig) {
  for (;;) {
    const status = await readStatus(signature, within(config, deadline));
    if (reached(status, signature, config)) return;
    if (status === null && (await chainPassed(lastValidBlockHeight, within(config, deadline)))) {
      // The last block the transaction could land in has passed. One more read closes the race with its landing.
      const last = await readStatus(signature, within(config, deadline));
      if (reached(last, signature, config)) return;
      if (last === null) throw new SwapSendError(EXPIRED, HTTP_UNPROCESSABLE_ENTITY, signature);
    }
    const left = deadline - Date.now();
    if (left <= 0) throw new SwapSendError(NOT_CONFIRMED, HTTP_GATEWAY_TIMEOUT, signature);
    await sleep(Math.min(config.swap.confirm.pollMs, left));
  }
}

/**
 * Sends the transaction the wallet signed, byte for byte, through our RPC with the preflight on, and waits until it
 * reaches the configured commitment, for at most `SWAP_CONFIRM_TIMEOUT_SECONDS` in all. Returns the signature. Phantom
 * may add instructions of its own before it signs (Lighthouse), so the bytes are not compared with the ones we built;
 * the programs they call must still all be on the list. `lastValidBlockHeight` is the build's: past it the swap can no
 * longer land.
 */
export async function sendSignedSwap(
  signedBase64: string,
  lastValidBlockHeight: number,
  config: SendConfig,
): Promise<string> {
  const deadline = Date.now() + config.swap.confirm.timeoutSeconds * MS_PER_SECOND;
  const signature = checkedSignature(signedBase64, config);
  await broadcast(signedBase64, signature, within(config, deadline));
  await confirm(signature, lastValidBlockHeight, deadline, config);
  return signature;
}

/**
 * Waits for a swap the wallet sent itself, on our RPC, for the same time and with the same answers as a swap we sent:
 * the commitment reached, a failure on the network, expired and never seen, or not confirmed yet. Returns the signature.
 * The block height comes from the page: one that is far past the chain's own cannot be a swap's, and would only keep the
 * server polling its RPC for the whole timeout, so it is refused before the first poll.
 */
export async function confirmSentSwap(
  signature: string,
  lastValidBlockHeight: number,
  config: SendConfig,
): Promise<string> {
  const deadline = Date.now() + config.swap.confirm.timeoutSeconds * MS_PER_SECOND;
  let height: number;
  try {
    height = await rpcCall(
      "getBlockHeight",
      [{ commitment: PREFLIGHT_COMMITMENT }],
      z.number(),
      within(config, deadline),
    );
  } catch {
    throw new SwapSendError(UNCERTAIN, HTTP_BAD_GATEWAY, signature);
  }
  if (lastValidBlockHeight > height + config.swap.confirm.maxBlocksAhead) {
    throw new SwapSendError(IMPLAUSIBLE_HEIGHT, HTTP_BAD_REQUEST, signature);
  }
  await confirm(signature, lastValidBlockHeight, deadline, config);
  return signature;
}
