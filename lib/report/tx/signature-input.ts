import { isSolanaSignature } from "@/lib/solana/transaction/signature";

export type SignatureInput =
  /** Nothing was typed. */
  | { kind: "empty" }
  /** A transaction signature: its report opens. */
  | { kind: "signature"; signature: string }
  /** Something else: the field keeps it and says so. */
  | { kind: "invalid"; text: string };

/** What the signature field got: the query value as the form sends it, with the spaces a paste brings. */
export function readSignatureInput(value: string | string[] | undefined): SignatureInput {
  const text = (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
  if (text === "") return { kind: "empty" };
  return isSolanaSignature(text) ? { kind: "signature", signature: text } : { kind: "invalid", text };
}
