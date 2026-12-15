import { z } from "zod";
import { solanaSignatureSchema } from "@/lib/solana/transaction/signature";
import { MS_PER_SECOND } from "@/lib/shared/time";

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
const failureSchema = z.object({ message: z.string() });

type SwapCall = {
  /** The signature of the transaction: every failure carries it, whatever the server said. */
  signature: string;
  /** The last block height the build was valid for. */
  lastValidBlockHeight: number;
  /** How long to wait for the answer: a little longer than the server's own limit. */
  waitSeconds: number;
};

type RelayInput = SwapCall & {
  signedTransactionBase64: string;
};

/** One call to our server that ends with the swap confirmed, failed or unknown; the signature, or the failure that carries it. */
async function callSwapRoute(path: string, body: Record<string, unknown>, call: SwapCall): Promise<string> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...body, lastValidBlockHeight: call.lastValidBlockHeight }),
      signal: AbortSignal.timeout(call.waitSeconds * MS_PER_SECOND),
    });
  } catch {
    throw new SwapFailure(UNKNOWN_OUTCOME, call.signature);
  }
  const answer: unknown = await response.json().catch(() => null);
  const sent = sentSchema.safeParse(answer);
  if (response.ok && sent.success) return sent.data.signature;
  const failure = failureSchema.safeParse(answer);
  throw new SwapFailure(failure.success ? failure.data.message : UNKNOWN_OUTCOME, call.signature);
}

/** Gives the signed swap of a wallet that only signs to our server, which sends it with the preflight on and waits for the confirmation. */
export function relaySwap(input: RelayInput): Promise<string> {
  return callSwapRoute("/api/swap/send", { transaction: input.signedTransactionBase64 }, input);
}

/** Asks our server to read the swap the wallet sent itself on our RPC until it is confirmed, failed or expired. */
export function confirmSwap(input: SwapCall): Promise<string> {
  return callSwapRoute("/api/swap/confirm", { signature: input.signature }, input);
}
