"use client";

import { useCallback, useState } from "react";
import { z } from "zod";
import type { JupiterQuote } from "@/lib/jupiter/schema";
import { useSolanaWallet } from "./use-solana-wallet";

export type SubmitState =
  | { status: "idle" }
  | { status: "signing" }
  | { status: "sent"; signature: string }
  | { status: "error"; message: string };

const transactionResponseSchema = z.object({ transaction: z.string().min(1) });

async function requestTransaction(quote: JupiterQuote, userPublicKey: string): Promise<string> {
  const response = await fetch("/api/swap/transaction", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ quote, userPublicKey }),
  });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      typeof body === "object" && body !== null && "error" in body ? String(body.error) : "Could not build the swap.";
    throw new Error(message);
  }
  return transactionResponseSchema.parse(body).transaction;
}

/** Builds the swap on the server, then has the connected wallet sign and send it. */
export function useSwapSubmit() {
  const { address, signAndSend } = useSolanaWallet();
  const [state, setState] = useState<SubmitState>({ status: "idle" });

  const submit = useCallback(
    async (quote: JupiterQuote) => {
      if (!address || !signAndSend) return;
      setState({ status: "signing" });
      try {
        const transaction = await requestTransaction(quote, address);
        setState({ status: "sent", signature: await signAndSend(transaction) });
      } catch (error) {
        setState({ status: "error", message: error instanceof Error ? error.message : "The swap failed." });
      }
    },
    [address, signAndSend],
  );

  const reset = useCallback(() => setState({ status: "idle" }), []);
  return { state, submit, reset };
}
