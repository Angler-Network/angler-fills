"use client";

import type { JupiterQuote } from "@/lib/jupiter/schema";
import { Money } from "@/lib/money";
import type { Gauge } from "@/lib/gauge/api";
import type { MainPool, TradePrices } from "@/lib/pretrade/api";
import { computeExpectedCost, type ExpectedCost } from "@/lib/pretrade/expected-cost";
import type { OwnCostState, ReportScope } from "@/lib/pretrade/own-cost";
import { flagThinLiquidity, type ThinLiquidity } from "@/lib/report/thin-liquidity";
import type { SwapToken } from "@/lib/solana/tokens";
import type { QueryState } from "./use-api-query";
import { useGauge } from "./use-gauge";
import { useMainPool } from "./use-main-pool";
import { useOwnTokenCost } from "./use-own-token-cost";
import { useTradePrices } from "./use-trade-prices";

export type PreTrade = {
  prices: QueryState<TradePrices>;
  pool: QueryState<MainPool>;
  /** Null until the quote and its prices are there. */
  cost: ExpectedCost | null;
  /** Null until the cost is priced and the pool is read. `flagged: null` means the pool has no known liquidity. */
  liquidity: ThinLiquidity | null;
  own: OwnCostState;
  /** Idle for a quote asset: news on a stablecoin or SOL says nothing about being late. */
  gauge: QueryState<Gauge>;
};

type PreTradeArgs = {
  /** The quote to price, or null while there is none. */
  quote: JupiterQuote | null;
  sellToken: SwapToken;
  buyToken: SwapToken;
  /** The token the card is about: the one the pool, the gauge and the wallet's past cost are read for, whichever side of the trade it is on. */
  token: SwapToken;
  wallet: string | null;
  /** The report counts a swap under its non-quote side, so for a quote asset its totals are another token's. */
  quoteAssets: readonly string[];
  reportScope: ReportScope;
};

/** The four sources behind the pre-trade panel, and the numbers computed from them. */
export function usePreTrade({
  quote,
  sellToken,
  buyToken,
  token,
  wallet,
  quoteAssets,
  reportScope,
}: PreTradeArgs): PreTrade {
  // Each read is keyed on what it is about, not on the quote: a new amount or slippage reads nothing again.
  const prices = useTradePrices({ inputMint: sellToken.mint, outputMint: buyToken.mint });
  const pool = useMainPool(token.mint);
  const isQuoteAsset = quoteAssets.includes(token.mint);
  const own = useOwnTokenCost(wallet, token.mint, quoteAssets, !isQuoteAsset, reportScope);
  const gauge = useGauge(isQuoteAsset ? null : token.mint);

  const cost =
    quote !== null && prices.status === "ready"
      ? computeExpectedCost({
          quote,
          input: { decimals: sellToken.decimals, priceUsd: prices.data.inputPriceUsd },
          output: { decimals: buyToken.decimals, priceUsd: prices.data.outputPriceUsd },
          solPriceUsd: prices.data.solPriceUsd,
          networkFeeLamports: prices.data.networkFeeEstimateLamports,
        })
      : null;

  const liquidity =
    cost?.status === "priced" && pool.status === "ready"
      ? flagThinLiquidity(
          new Money(cost.valueInUsd),
          pool.data.pool?.reserveInUsd ?? null,
          pool.data.thinLiquidityTradeShare,
        )
      : null;

  return { prices, pool, cost, liquidity, own, gauge };
}
