import { z } from "zod";
import { solanaSignatureSchema } from "@/lib/solana/signature";

/** The swap did not land. `signature` is the one to look up in an explorer, when the server had one. */
export class SwapFailure extends Error {
  constructor(
    message: string,
    readonly signature?: string,
  ) {
    super(message);
  }
}

const sentSchema = z.object({ signature: solanaSignatureSchema });
const failureSchema = z.object({ error: z.string(), signature: solanaSignatureSchema.optional() });

/** Gives the signed swap to our server, which sends it with the preflight on and waits for the confirmation. */
export async function relaySwap(signedTransactionBase64: string): Promise<string> {
  const response = await fetch("/api/swap/send", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ transaction: signedTransactionBase64 }),
  });
  const body: unknown = await response.json().catch(() => null);
  const sent = sentSchema.safeParse(body);
  if (response.ok && sent.success) return sent.data.signature;
  const failure = failureSchema.safeParse(body);
  throw new SwapFailure(
    failure.success ? failure.data.error : "The swap could not be sent.",
    failure.success ? failure.data.signature : undefined,
  );
}
