import {
  address,
  appendTransactionMessageInstructions,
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
import { sampleAddress } from "@/tests/support/solana-samples";

/** Jupiter v6, the program of a swap: on the default list of programs our server sends. */
export const JUPITER_PROGRAM = "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4";
const BLOCKHASH = blockhash(sampleAddress(10));

async function messageFor(programs: readonly string[]) {
  const payer = await generateKeyPairSigner();
  return pipe(
    createTransactionMessage({ version: 0 }),
    (message) => setTransactionMessageFeePayerSigner(payer, message),
    (message) =>
      setTransactionMessageLifetimeUsingBlockhash({ blockhash: BLOCKHASH, lastValidBlockHeight: 1n }, message),
    (message) =>
      appendTransactionMessageInstructions(
        programs.map((program) => ({ programAddress: address(program) })),
        message,
      ),
  );
}

/** A transaction the fee payer signed, as the wallet would return it: its wire bytes in base64, and its signature. */
export async function signedTransaction(
  programs: readonly string[] = [JUPITER_PROGRAM],
): Promise<{ base64: string; signature: string }> {
  const signed = await signTransactionMessageWithSigners(await messageFor(programs));
  return { base64: getBase64EncodedWireTransaction(signed), signature: getSignatureFromTransaction(signed) };
}

/** The same transaction, nobody signed yet. */
export async function unsignedTransaction(): Promise<string> {
  return getBase64EncodedWireTransaction(compileTransaction(await messageFor([JUPITER_PROGRAM])));
}
