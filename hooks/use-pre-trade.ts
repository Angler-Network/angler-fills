"use client";

import type { JupiterQuote } from "@/lib/jupiter/schema";
import { Money } from "@/lib/money";
import type { Gauge } from "@/lib/gauge/api";
import type { MainPool, TradePrices } from "@/lib/pretrade/api";
import { computeExpectedCost, type ExpectedCost } from "@/lib/pretrade/expected-cost";
import type { OwnTokenCost } from "@/lib/pretrade/own-cost";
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
  own: OwnTokenCost | null;
  /** Idle for a quote asset: news on a stablecoin or SOL says nothing about being late. */
  gauge: QueryState<Gauge>;
};

type PreTradeArgs = {
  /** The quote to price, or null while there is none. */
  quote: JupiterQuote | null;
  sellToken: SwapToken;
  buyToken: SwapToken;
  wallet: string | null;
  /** The report counts a swap under its non-quote side, so for a quote asset its totals are another token's. */
  quoteAssets: readonly string[];
};

/** The four sources behind the pre-trade panel, and the numbers computed from them. */
export function usePreTrade({ quote, sellToken, buyToken, wallet, quoteAssets }: PreTradeArgs): PreTrade {
  // Each read is keyed on what it is about, not on the quote: a new amount or slippage reads nothing again.
  const prices = useTradePrices({ inputMint: sellToken.mint, outputMint: buyToken.mint });
  const pool = useMainPool(buyToken.mint);
  const isQuoteAsset = quoteAssets.includes(buyToken.mint);
  const own = useOwnTokenCost(isQuoteAsset ? null : wallet, buyToken.mint);
  const gauge = useGauge(isQuoteAsset ? null : buyToken.mint);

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
