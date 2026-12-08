import { z } from "zod";
import { solanaSignatureSchema } from "@/lib/solana/signature";

/** The most a transaction may weigh: one network packet (protocol constant). Base64 turns 3 bytes into 4 characters. */
const MAX_TRANSACTION_BYTES = 1232;
const MAX_TRANSACTION_BASE64_CHARS = Math.ceil(MAX_TRANSACTION_BYTES / 3) * 4;

/**
 * Body of our own POST /api/swap/send: the transaction the wallet signed, as base64, and the last block height the build
 * said it is valid for. The height only decides what the answer says when the swap does not land.
 */
export const sendRequestSchema = z.object({
  lastValidBlockHeight: z.number().int().nonnegative(),
  transaction: z
    .string()
    .min(1)
    .max(MAX_TRANSACTION_BASE64_CHARS)
    .regex(/^[A-Za-z0-9+/]+={0,2}$/, "base64"),
});

/** Body of our own POST /api/swap/confirm: the signature of a swap the wallet sent itself, and the build's last valid block height. */
export const confirmRequestSchema = z.object({
  signature: solanaSignatureSchema,
  lastValidBlockHeight: z.number().int().nonnegative(),
});
