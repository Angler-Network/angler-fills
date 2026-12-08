import { z } from "zod";

const BASE58_CLASS = "[1-9A-HJ-NP-Za-km-z]";
/** 32 bytes in base58. */
const ADDRESS_LENGTH = { min: 32, max: 44 };
/** 64 bytes in base58. */
const SIGNATURE_LENGTH = { min: 86, max: 88 };

const ADDRESS = new RegExp(`^${BASE58_CLASS}{${ADDRESS_LENGTH.min},${ADDRESS_LENGTH.max}}$`);
const SIGNATURE = new RegExp(`^${BASE58_CLASS}{${SIGNATURE_LENGTH.min},${SIGNATURE_LENGTH.max}}$`);

export function isSolanaAddress(value: string): boolean {
  return ADDRESS.test(value);
}

export function isSolanaSignature(value: string): boolean {
  return SIGNATURE.test(value);
}

export const solanaSignatureSchema = z.string().regex(SIGNATURE, "a base58 Solana transaction signature");
