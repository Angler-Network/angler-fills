"use client";

import { useEffect, useState } from "react";
import { referenceAmount } from "@/lib/jupiter/quoted-cost";
import { inputValueUsd, quotedCost } from "@/lib/pretrade/quoted-cost";
import { loadQuote } from "@/lib/swap/load-quote";
import { useTradePrices } from "./use-trade-prices";

/**
 * Inside the server's shared-quote window (`QUOTE_SHARE_SECONDS`, 15): the swap card asking for the same swap gets the
 * answer this page shows, or the page shows the card's answer at its next read.
 */
const LIVE_REFRESH_MS = 10_000;

export type LiveSwap = {
  inputMint: string;
  outputMint: string;
  /** Base units of the input, the entry's size. */
  amount: string;
  inputDecimals: number;
  /** The reference quote's size in USD (`QUOTE_REFERENCE_USD`). */
  referenceUsd: string;
};

export type LiveEntryCost = { bps: string; readAt: string } | null;

/**
 * The entry swap's cost now, read again every 10 seconds while the page is visible, exactly as the swap card prices
 * it: the same prices read, the same two quotes (the reference scaled from the input's dollar value), the same
 * `quotedCost`, network fee included.
 */
export function useLiveEntryCost(swap: LiveSwap): LiveEntryCost {
  const [cost, setCost] = useState<LiveEntryCost>(null);
  const prices = useTradePrices({ inputMint: swap.inputMint, outputMint: swap.outputMint });
  const ready = prices.status === "ready" ? prices.data : null;
  const valueUsd = ready === null ? null : inputValueUsd(swap.amount, swap.inputDecimals, ready.inputPriceUsd);
  const key =
    ready === null || valueUsd === null
      ? null
      : JSON.stringify({
          ...swap,
          valueUsd,
          solPriceUsd: ready.solPriceUsd,
          networkFeeLamports: ready.networkFeeEstimateLamports,
        });
  useEffect(() => {
    if (key === null) return;
    const { inputMint, outputMint, amount, referenceUsd, valueUsd, solPriceUsd, networkFeeLamports } = JSON.parse(
      key,
    ) as LiveSwap & { valueUsd: string; solPriceUsd: string | null; networkFeeLamports: number };
    const controller = new AbortController();
    const ask = (size: string) =>
      loadQuote({ inputMint, outputMint, amount: size, slippageBps: null }, controller.signal);
    const read = () => {
      if (document.hidden) return;
      void Promise.all([ask(amount), ask(referenceAmount(amount, valueUsd, referenceUsd))]).then(
        ([size, reference]) => {
          const priced = quotedCost({
            quote: size.quote,
            reference: reference.quote,
            valueInUsd: valueUsd,
            solPriceUsd,
            networkFeeLamports,
          });
          setCost({ bps: priced.expected.totalBps, readAt: size.provenance.readAt });
        },
        () => undefined,
      );
    };
    read();
    const timer = window.setInterval(read, LIVE_REFRESH_MS);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [key]);
  return cost;
}
