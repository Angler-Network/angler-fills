"use client";

import { useCallback, useRef, useState } from "react";
import { z } from "zod";
import type { JupiterQuote } from "@/lib/jupiter/schema";
import { fetchRoute, readApiJson } from "@/lib/api/read-json";
import { saveExpected } from "@/lib/swap/quote/expected-record";
import { confirmSwap, relaySwap, SwapFailure } from "./relay-swap";
import { useSolanaWallet } from "../use-solana-wallet";

export type SubmitState =
  | { status: "idle" }
  | { status: "signing" }
  /** `sentAtMs`: client time when the wallet handed the signed swap on, before it landed. Null when it was not seen. */
  | { status: "sent"; signature: string; sentAtMs: number | null }
  | { status: "error"; message: string; signature?: string };

const QUOTE_EXPIRED = "The quote expired before the wallet could be asked. Nothing was signed.";

const transactionResponseSchema = z.object({
  transaction: z.string().min(1),
  lastValidBlockHeight: z.number().int().nonnegative(),
  sendTimeoutSeconds: z.number().positive(),
});

type BuiltSwap = z.infer<typeof transactionResponseSchema>;

async function requestTransaction(quote: JupiterQuote, userPublicKey: string): Promise<BuiltSwap> {
  const response = await fetchRoute("/api/swap/transaction", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ quote, userPublicKey }),
  });
  const parsed = transactionResponseSchema.safeParse(await readApiJson(response, "Could not build the swap."));
  if (!parsed.success) throw new Error("The swap came back in a format this app does not understand.");
  return parsed.data;
}

/**
 * Builds the swap on the server, which sets its limits and simulates it first, then has the connected wallet sign and
 * send it. The transaction goes to the wallet as built: nothing changes it after the wallet signed.
 */
export function useSwapSubmit() {
  const { address, sendSwap } = useSolanaWallet();
  const [state, setState] = useState<SubmitState>({ status: "idle" });
  const attempt = useRef(0);
  const inFlight = useRef(false);

  /**
   * Resolves true when the transaction was sent and this attempt was not superseded by a reset. `validUntil` (client
   * time in ms) is checked right before the wallet is asked, after the transaction has been built: a quote that is too
   * old is refused with a message and nothing is signed.
   */
  const submit = useCallback(
    async (quote: JupiterQuote, validUntil?: number): Promise<boolean> => {
      if (!address || !sendSwap || inFlight.current) return false;
      inFlight.current = true;
      attempt.current += 1;
      const mine = attempt.current;
      setState({ status: "signing" });
      try {
        const built = await requestTransaction(quote, address);
        if (validUntil !== undefined && Date.now() >= validUntil) throw new Error(QUOTE_EXPIRED);
        const call = { lastValidBlockHeight: built.lastValidBlockHeight, waitSeconds: built.sendTimeoutSeconds };
        // The first of the two calls marks the moment the signed swap left the wallet: the relay when our server sends
        // it, the confirmation when the wallet sent it itself.
        let sentAtMs: number | null = null;
        const signature = await sendSwap(built.transaction, {
          relay: (signedTransactionBase64, signed) => {
            sentAtMs ??= Date.now();
            return relaySwap({ ...call, signedTransactionBase64, signature: signed });
          },
          confirm: (sent) => {
            sentAtMs ??= Date.now();
            return confirmSwap({ ...call, signature: sent });
          },
        });
        saveExpected(quote, signature);
        if (attempt.current !== mine) return false;
        setState({ status: "sent", signature, sentAtMs });
        return true;
      } catch (error) {
        if (attempt.current === mine) {
          setState({
            status: "error",
            message: error instanceof Error ? error.message : "The swap failed.",
            ...(error instanceof SwapFailure && error.signature ? { signature: error.signature } : {}),
          });
        }
        return false;
      } finally {
        inFlight.current = false;
      }
    },
    [address, sendSwap],
  );

  const reset = useCallback(() => {
    attempt.current += 1;
    setState({ status: "idle" });
  }, []);
  return { state, submit, reset };
}
