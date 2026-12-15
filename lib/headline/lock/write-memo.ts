import "server-only";
import { setTimeout as sleep } from "node:timers/promises";
import {
  address,
  appendTransactionMessageInstruction,
  type Blockhash,
  createKeyPairSignerFromBytes,
  createTransactionMessage,
  getBase64EncodedWireTransaction,
  getSignatureFromTransaction,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
} from "@solana/kit";
import { z } from "zod";
import type { AppConfig } from "@/lib/config/config";
import { RpcError, rpcCall } from "@/lib/solana/rpc";
import { MS_PER_SECOND } from "@/lib/shared/time";

type MemoConfig = Pick<AppConfig, "solanaRpcUrl" | "upstreamTimeoutMs" | "swap"> & {
  lock: { signerKey: readonly number[]; memoProgram: string; confirmSeconds: number };
};

/** The memo was not confirmed in time, or the network refused it. The message is for the log and the page; it holds no key. */
export class MemoWriteError extends Error {}

const blockhashSchema = z.object({
  value: z.object({ blockhash: z.string(), lastValidBlockHeight: z.number().int() }),
});

const statusSchema = z.object({
  value: z.array(z.object({ confirmationStatus: z.string().nullish(), err: z.unknown().nullable() }).nullable()),
});

const CONFIRMED = new Set(["confirmed", "finalized"]);

/**
 * Writes `text` to the chain with the Memo program, paid and signed by the server's lock wallet, and waits until it is
 * confirmed. The transaction holds the memo alone: no transfer, no other program. Answers its signature.
 */
export async function writeMemo(text: string, config: MemoConfig): Promise<string> {
  const signer = await createKeyPairSignerFromBytes(new Uint8Array(config.lock.signerKey));
  const { value: latest } = await rpcCall("getLatestBlockhash", [{ commitment: "confirmed" }], blockhashSchema, config);
  const message = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayerSigner(signer, m),
    (m) =>
      setTransactionMessageLifetimeUsingBlockhash(
        { blockhash: latest.blockhash as Blockhash, lastValidBlockHeight: BigInt(latest.lastValidBlockHeight) },
        m,
      ),
    (m) =>
      appendTransactionMessageInstruction(
        { programAddress: address(config.lock.memoProgram), data: new TextEncoder().encode(text) },
        m,
      ),
  );
  const signed = await signTransactionMessageWithSigners(message);
  const signature = getSignatureFromTransaction(signed);
  const send = () =>
    rpcCall(
      "sendTransaction",
      [getBase64EncodedWireTransaction(signed), { encoding: "base64", preflightCommitment: "confirmed" }],
      z.string(),
      config,
    );
  // The same signed transaction sent again cannot land twice: a refusal of a busy public RPC gets one more try.
  await send().catch(async (error: unknown) => {
    if (!(error instanceof RpcError)) throw error;
    await sleep(config.swap.confirm.pollMs);
    return send();
  });
  return confirmMemo(signature, config);
}

/**
 * Asks for the memo's status until it is confirmed, the network refused it, or `confirmSeconds` passed. A status read
 * that fails (a public RPC answers HTTP 429 to a burst of reads) is asked again at the next poll, not taken as a refusal.
 */
export async function confirmMemo(signature: string, config: MemoConfig): Promise<string> {
  const deadline = Date.now() + config.lock.confirmSeconds * MS_PER_SECOND;
  let lastFailure: unknown = null;
  while (Date.now() < deadline) {
    await sleep(config.swap.confirm.pollMs);
    const read = await rpcCall("getSignatureStatuses", [[signature]], statusSchema, config).catch((error: unknown) => {
      lastFailure = error;
      return null;
    });
    const status = read?.value[0];
    if (status?.err != null) throw new MemoWriteError("The network refused the memo transaction.");
    if (status?.confirmationStatus != null && CONFIRMED.has(status.confirmationStatus)) return signature;
  }
  const why = lastFailure instanceof RpcError ? ` The last status read failed: ${lastFailure.message}` : "";
  throw new MemoWriteError(`The memo was not confirmed in time.${why}`);
}
