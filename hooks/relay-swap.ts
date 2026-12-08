import { z } from "zod";
import { solanaSignatureSchema } from "@/lib/solana/signature";
import { MS_PER_SECOND } from "@/lib/time";

/** The swap did not land, or it is not known whether it did. `signature` is the one to look up in an explorer. */
export class SwapFailure extends Error {
  constructor(
    message: string,
    readonly signature?: string,
  ) {
    super(message);
  }
}

const UNKNOWN_OUTCOME =
  "The answer did not come back, so the swap may have been sent. Check the signature before you try again.";

const sentSchema = z.object({ signature: solanaSignatureSchema });
const failureSchema = z.object({ error: z.string() });

type RelayInput = {
  signedTransactionBase64: string;
  /** The signature of those bytes, read from them: every failure carries it, whatever the server said. */
  signature: string;
  /** The last block height the build was valid for. */
  lastValidBlockHeight: number;
  /** How long to wait for the answer: a little longer than the server's own limit. */
  waitSeconds: number;
};

/** Gives the signed swap to our server, which sends it with the preflight on and waits for the confirmation. */
export async function relaySwap(input: RelayInput): Promise<string> {
  let response: Response;
  try {
    response = await fetch("/api/swap/send", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        transaction: input.signedTransactionBase64,
        lastValidBlockHeight: input.lastValidBlockHeight,
      }),
      signal: AbortSignal.timeout(input.waitSeconds * MS_PER_SECOND),
    });
  } catch {
    throw new SwapFailure(UNKNOWN_OUTCOME, input.signature);
  }
  const body: unknown = await response.json().catch(() => null);
  const sent = sentSchema.safeParse(body);
  if (response.ok && sent.success) return sent.data.signature;
  const failure = failureSchema.safeParse(body);
  throw new SwapFailure(failure.success ? failure.data.error : UNKNOWN_OUTCOME, input.signature);
}
