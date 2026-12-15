"use client";

import { useState } from "react";
import { type QuoteAmounts, referenceAmount, roundTripShares } from "@/lib/jupiter/quoted-cost";
import { BPS_SCALE, parseDecimal, toDecimalString } from "@/lib/shared/money";
import { loadQuote } from "@/lib/swap/quote/load-quote";

export type RoundTripSwap = {
  inputMint: string;
  outputMint: string;
  /** The card's two quotes of the entry: at size and at the reference. */
  size: QuoteAmounts;
  reference: QuoteAmounts;
  valueInUsd: string;
  networkFeeUsd: string | null;
  referenceUsd: string;
};

export type RoundTripState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; bps: string; readAt: string }
  | { status: "error"; message: string };

/**
 * The round trip of the card's swap, read on demand: the exit of what the entry buys, at size and at the reference,
 * beside the card's own two entry quotes, measured as the headline backtest measures a trade (`roundTripShares`), plus
 * one network fee per swap.
 */
export function useRoundTripCheck(swap: RoundTripSwap): { state: RoundTripState; read: () => void } {
  const [state, setState] = useState<RoundTripState>({ status: "idle" });
  const read = () => {
    setState({ status: "loading" });
    const ask = (amount: string) =>
      loadQuote(
        { inputMint: swap.outputMint, outputMint: swap.inputMint, amount, slippageBps: null },
        new AbortController().signal,
      ).then((answer) => answer.quote);
    Promise.all([
      ask(swap.size.outAmount),
      ask(referenceAmount(swap.size.outAmount, swap.valueInUsd, swap.referenceUsd)),
    ]).then(
      ([exit, exitReference]) => {
        const trip = roundTripShares(
          { size: swap.size, reference: swap.reference },
          { size: exit, reference: exitReference },
        );
        const fee =
          swap.networkFeeUsd === null
            ? parseDecimal("0")
            : parseDecimal(swap.networkFeeUsd).div(parseDecimal(swap.valueInUsd)).times(BPS_SCALE);
        const bps = parseDecimal(trip.total).times(BPS_SCALE).plus(fee.times(2));
        setState({ status: "ready", bps: toDecimalString(bps), readAt: new Date().toISOString() });
      },
      (error: unknown) =>
        setState({ status: "error", message: error instanceof Error ? error.message : "Could not get a quote." }),
    );
  };
  return { state, read };
}
