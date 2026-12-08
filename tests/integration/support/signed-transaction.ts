import {
  address,
  appendTransactionMessageInstruction,
  blockhash,
  compileTransaction,
  createTransactionMessage,
  generateKeyPairSigner,
  getBase64EncodedWireTransaction,
  getSignatureFromTransaction,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
} from "@solana/kit";
import { sampleAddress } from "@/lib/test/solana-samples";

const NOOP_PROGRAM = address(sampleAddress(9));
const BLOCKHASH = blockhash(sampleAddress(10));

async function messageFor() {
  const payer = await generateKeyPairSigner();
  return pipe(
    createTransactionMessage({ version: 0 }),
    (message) => setTransactionMessageFeePayerSigner(payer, message),
    (message) =>
      setTransactionMessageLifetimeUsingBlockhash({ blockhash: BLOCKHASH, lastValidBlockHeight: 1n }, message),
    (message) => appendTransactionMessageInstruction({ programAddress: NOOP_PROGRAM }, message),
  );
}

/** A transaction the fee payer signed, as the wallet would return it: its wire bytes in base64, and its signature. */
export async function signedTransaction(): Promise<{ base64: string; signature: string }> {
  const signed = await signTransactionMessageWithSigners(await messageFor());
  return { base64: getBase64EncodedWireTransaction(signed), signature: getSignatureFromTransaction(signed) };
}

/** The same transaction, nobody signed yet. */
export async function unsignedTransaction(): Promise<string> {
  return getBase64EncodedWireTransaction(compileTransaction(await messageFor()));
}
