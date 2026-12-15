"use client";

import { useState } from "react";
import { referenceAmount } from "@/lib/jupiter/quoted-cost";
import { type LadderRow, ladderPlans, ladderRow } from "@/lib/headline/view/backtest/size-ladder";
import { loadQuote } from "@/lib/swap/quote/load-quote";

export type LadderSwap = {
  inputMint: string;
  outputMint: string;
  input: { priceUsd: string; decimals: number };
  referenceUsd: string;
  networkFeeUsd: string | null;
};

export type LadderState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; rows: LadderRow[]; readAt: string }
  | { status: "error"; message: string };

/**
 * The rule's round trip at each ladder size, read on demand: four Jupiter quotes per size through the swap card's route
 * (the entry at size and at the reference, the exit of what the entry bought at size and at the reference).
 */
export function useSizeLadder(swap: LadderSwap): { state: LadderState; read: () => void } {
  const [state, setState] = useState<LadderState>({ status: "idle" });
  const read = () => {
    setState({ status: "loading" });
    const controller = new AbortController();
    const ask = (inputMint: string, outputMint: string, amount: string) =>
      loadQuote({ inputMint, outputMint, amount, slippageBps: null }, controller.signal).then((answer) => answer.quote);
    const rows = ladderPlans(swap.input, swap.referenceUsd).map(async (plan) => {
      const [entry, entryReference] = await Promise.all([
        ask(swap.inputMint, swap.outputMint, plan.amount),
        ask(swap.inputMint, swap.outputMint, plan.referenceAmount),
      ]);
      const [exit, exitReference] = await Promise.all([
        ask(swap.outputMint, swap.inputMint, entry.outAmount),
        ask(swap.outputMint, swap.inputMint, referenceAmount(entry.outAmount, plan.sizeUsd, swap.referenceUsd)),
      ]);
      return ladderRow(plan.sizeUsd, { entry, entryReference, exit, exitReference }, swap.networkFeeUsd);
    });
    Promise.all(rows).then(
      (done) => setState({ status: "ready", rows: done, readAt: new Date().toISOString() }),
      (error: unknown) =>
        setState({ status: "error", message: error instanceof Error ? error.message : "Could not get a quote." }),
    );
  };
  return { state, read };
}
