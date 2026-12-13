"use client";

import { useEffect, useState } from "react";
import { sizeCostBps } from "@/lib/jupiter/quoted-cost";
import { parseDecimal, toDecimalString } from "@/lib/money";
import { loadQuote } from "@/lib/swap/load-quote";

/**
 * Inside the server's shared-quote window (`QUOTE_SHARE_SECONDS`, 15): the swap card asking for the same swap gets the
 * answer this page shows, or the page shows the card's answer at its next read.
 */
const LIVE_REFRESH_MS = 10_000;

export type LiveSwap = {
  inputMint: string;
  outputMint: string;
  amount: string;
  referenceAmount: string;
  networkFeeBps: string;
};

export type LiveEntryCost = { bps: string; readAt: string } | null;

/**
 * The entry swap's cost now, read again every 10 seconds while the page is visible: the same two quotes, the same
 * route (`/api/swap/quote`) and the same formula as the swap card, plus the backtest's network fee.
 */
export function useLiveEntryCost(swap: LiveSwap | null): LiveEntryCost {
  const [cost, setCost] = useState<LiveEntryCost>(null);
  const key = swap === null ? null : JSON.stringify(swap);
  useEffect(() => {
    if (key === null) return;
    const { inputMint, outputMint, amount, referenceAmount, networkFeeBps } = JSON.parse(key) as LiveSwap;
    const controller = new AbortController();
    const ask = (size: string) =>
      loadQuote({ inputMint, outputMint, amount: size, slippageBps: null }, controller.signal);
    const read = () => {
      if (document.hidden) return;
      void Promise.all([ask(amount), ask(referenceAmount)]).then(
        ([size, reference]) => {
          const share = parseDecimal(sizeCostBps(size.quote, reference.quote));
          setCost({ bps: toDecimalString(share.plus(parseDecimal(networkFeeBps))), readAt: size.provenance.readAt });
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
