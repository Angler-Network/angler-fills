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
import type { AppConfig } from "@/lib/config";
import { rpcCall } from "@/lib/solana/rpc";
import { MS_PER_SECOND } from "@/lib/time";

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
  await rpcCall(
    "sendTransaction",
    [getBase64EncodedWireTransaction(signed), { encoding: "base64", preflightCommitment: "confirmed" }],
    z.string(),
    config,
  );
  const deadline = Date.now() + config.lock.confirmSeconds * MS_PER_SECOND;
  while (Date.now() < deadline) {
    await sleep(config.swap.confirm.pollMs);
    const { value } = await rpcCall("getSignatureStatuses", [[signature]], statusSchema, config);
    const [status] = value;
    if (status?.err != null) throw new MemoWriteError("The network refused the memo transaction.");
    if (status?.confirmationStatus != null && CONFIRMED.has(status.confirmationStatus)) return signature;
  }
  throw new MemoWriteError("The memo was not confirmed in time.");
}
