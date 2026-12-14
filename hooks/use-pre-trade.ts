"use client";

import { useState } from "react";
import type { JupiterQuote } from "@/lib/jupiter/schema";
import { quoteAnswerSchema } from "@/lib/jupiter/quote-answer";
import { Money } from "@/lib/money";
import type { Gauge } from "@/lib/gauge/api";
import type { MainPool, TradePrices } from "@/lib/pretrade/api";
import type { OwnCostState, ReportScope } from "@/lib/pretrade/own-cost";
import { referenceAmount } from "@/lib/jupiter/quoted-cost";
import { inputValueUsd, quotedCost, type QuotedCost } from "@/lib/pretrade/quoted-cost";
import { flagThinLiquidity, type ThinLiquidity } from "@/lib/report/thin-liquidity";
import type { SwapToken } from "@/lib/solana/tokens";
import type { NetworkFeeEstimate } from "@/lib/swap/fee-estimate-schema";
import { noteExpected } from "@/lib/swap/expected-record";
import { quoteQuery } from "@/lib/swap/load-quote";
import { type QueryState, useApiQuery } from "./use-api-query";
import { useGauge } from "./use-gauge";
import { useMainPool } from "./use-main-pool";
import { useOwnTokenCost } from "./use-own-token-cost";
import { useTradePrices } from "./use-trade-prices";

export type PreTradeCost =
  | QuotedCost
  /** The reference quote is sized in dollars: without a price of the token sold there is none. */
  | { status: "no_price" }
  | { status: "reference_failed"; message: string };

export type PreTrade = {
  prices: QueryState<TradePrices>;
  pool: QueryState<MainPool>;
  /** Null until the quote, its prices and the reference quote are there. */
  cost: PreTradeCost | null;
  /** Null until the cost is priced and the pool is read. `flagged: null` means the pool has no known liquidity. */
  liquidity: ThinLiquidity | null;
  own: OwnCostState;
  /** Idle for a quote asset: news on a stablecoin or SOL says nothing about being late. */
  gauge: QueryState<Gauge>;
};

type PreTradeArgs = {
  /** The quote to price, or null while there is none. */
  quote: JupiterQuote | null;
  /** The network fee its swap is expected to pay, from the same answer. */
  networkFee: NetworkFeeEstimate | null;
  sellToken: SwapToken;
  buyToken: SwapToken;
  /** The token the card is about: the one the pool, the gauge and the wallet's past cost are read for, whichever side of the trade it is on. */
  token: SwapToken;
  wallet: string | null;
  /** The report counts a swap under its non-quote side, so for a quote asset its totals are another token's. */
  quoteAssets: readonly string[];
  reportScope: ReportScope;
  /** The size of the reference quote, in USD (`QUOTE_REFERENCE_USD`). */
  referenceUsd: string;
};

/** A reference answer kept with the pair it was read for, so the cost of the next quote of the pair does not flash away. */
type KeptReference = { pair: string; quote: JupiterQuote };

/**
 * A reference quote of the pair at about `referenceUsd`, read again for each new quote of the card, so it and the quote
 * are of the same moment: `buy` is the trade's direction, `sell` the other way, selling about $1 of what it buys. The
 * two give the arrival mid. The last one of the pair stands in while the next is read.
 */
function useReferenceQuote(
  quote: JupiterQuote | null,
  valueUsd: string | null,
  referenceUsd: string,
  direction: "buy" | "sell",
) {
  const [seen, setSeen] = useState<{ quote: JupiterQuote | null; reads: number }>({ quote, reads: 0 });
  if (quote !== seen.quote) setSeen({ quote, reads: seen.reads + 1 });
  const buy = direction === "buy";
  const url =
    quote === null || valueUsd === null
      ? null
      : `/api/swap/quote?${quoteQuery({
          inputMint: buy ? quote.inputMint : quote.outputMint,
          outputMint: buy ? quote.outputMint : quote.inputMint,
          amount: referenceAmount(buy ? quote.inAmount : quote.outAmount, valueUsd, referenceUsd),
          // The slippage limit moves only the minimum out, which the reference is not read for.
          slippageBps: null,
        })}`;
  const state = useApiQuery(url, quoteAnswerSchema, seen.reads);
  const pair = quote === null ? "" : `${quote.inputMint}>${quote.outputMint}`;
  const [kept, setKept] = useState<KeptReference | null>(null);
  if (state.status === "ready" && kept?.quote !== state.data.quote) setKept({ pair, quote: state.data.quote });
  return { state, kept: kept?.pair === pair ? kept.quote : null };
}

/** The sources behind the pre-trade panel, and the numbers computed from them. */
export function usePreTrade({
  quote,
  networkFee,
  sellToken,
  buyToken,
  token,
  wallet,
  quoteAssets,
  reportScope,
  referenceUsd,
}: PreTradeArgs): PreTrade {
  // Each read is keyed on what it is about, not on the quote: a new amount or slippage reads nothing again.
  const prices = useTradePrices({ inputMint: sellToken.mint, outputMint: buyToken.mint });
  const pool = useMainPool(token.mint);
  const isQuoteAsset = quoteAssets.includes(token.mint);
  const own = useOwnTokenCost(wallet, token.mint, quoteAssets, !isQuoteAsset, reportScope);
  const gauge = useGauge(isQuoteAsset ? null : token.mint);

  const ready = quote !== null && prices.status === "ready" ? { quote, prices: prices.data } : null;
  const valueUsd =
    ready === null ? null : inputValueUsd(ready.quote.inAmount, sellToken.decimals, ready.prices.inputPriceUsd);
  const reference = useReferenceQuote(ready?.quote ?? null, valueUsd, referenceUsd, "buy");
  const sellReference = useReferenceQuote(ready?.quote ?? null, valueUsd, referenceUsd, "sell");

  let cost: PreTradeCost | null = null;
  if (ready !== null && valueUsd === null) cost = { status: "no_price" };
  else if (ready !== null && networkFee !== null && reference.kept !== null && sellReference.kept !== null) {
    cost = quotedCost({
      quote: ready.quote,
      reference: reference.kept,
      sellReference: sellReference.kept,
      valueInUsd: valueUsd,
      solPriceUsd: ready.prices.solPriceUsd,
      networkFee,
    });
    // The swap that signs this quote keeps what the card expected of it (`saveExpected`).
    noteExpected(ready.quote, {
      inputMint: ready.quote.inputMint,
      outputMint: ready.quote.outputMint,
      inAmount: ready.quote.inAmount,
      quotedOutAmount: ready.quote.outAmount,
      midTokens: new Money(cost.midRate).times(new Money(10).pow(sellToken.decimals - buyToken.decimals)).toFixed(),
      inputDecimals: sellToken.decimals,
      outputDecimals: buyToken.decimals,
      expectedBps: cost.expected.totalBps,
      expectedFeeLamports: cost.networkFee.lamports,
      valueInUsd: cost.valueInUsd,
      solPriceUsd: ready.prices.solPriceUsd,
      quotedAt: new Date().toISOString(),
    });
  } else if (reference.state.status === "error")
    cost = { status: "reference_failed", message: reference.state.message };
  else if (sellReference.state.status === "error")
    cost = { status: "reference_failed", message: sellReference.state.message };

  const liquidity =
    cost?.status === "priced" && cost.valueInUsd !== null && pool.status === "ready"
      ? flagThinLiquidity(
          new Money(cost.valueInUsd),
          pool.data.pool?.reserveInUsd ?? null,
          pool.data.thinLiquidityTradeShare,
        )
      : null;

  return { prices, pool, cost, liquidity, own, gauge };
}
