import { getSignatureFromTransaction, getTransactionDecoder } from "@solana/kit";
import { z } from "zod";

const BASE58_CLASS = "[1-9A-HJ-NP-Za-km-z]";
/** 64 bytes in base58. */
const SIGNATURE_LENGTH = { min: 86, max: 88 };
const SIGNATURE = new RegExp(`^${BASE58_CLASS}{${SIGNATURE_LENGTH.min},${SIGNATURE_LENGTH.max}}$`);

export function isSolanaSignature(value: string): boolean {
  return SIGNATURE.test(value);
}

export const solanaSignatureSchema = z.string().regex(SIGNATURE, "a base58 Solana transaction signature");

/** The signature a signed transaction goes by in an explorer: the fee payer's, its first. Throws when the fee payer has not signed. */
export function signatureOfTransaction(transaction: Uint8Array): string {
  return getSignatureFromTransaction(getTransactionDecoder().decode(transaction));
}
