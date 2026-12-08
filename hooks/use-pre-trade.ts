"use client";

import type { JupiterQuote } from "@/lib/jupiter/schema";
import { Money } from "@/lib/money";
import type { MainPool, TradePrices } from "@/lib/pretrade/api";
import { computeExpectedCost, type ExpectedCost } from "@/lib/pretrade/expected-cost";
import type { OwnTokenCost } from "@/lib/pretrade/own-cost";
import { flagThinLiquidity, type ThinLiquidity } from "@/lib/report/thin-liquidity";
import type { SwapToken } from "@/lib/solana/tokens";
import type { QueryState } from "./use-api-query";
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
};

type PreTradeArgs = {
  /** The quote the card would sign, or null while there is none. */
  quote: JupiterQuote | null;
  sellToken: SwapToken;
  buyToken: SwapToken;
  wallet: string | null;
};

/** The three sources behind the pre-trade panel, and the numbers computed from them. */
export function usePreTrade({ quote, sellToken, buyToken, wallet }: PreTradeArgs): PreTrade {
  // Nothing is read before the user has a quote: the report behind the own cost is the heaviest call of the app.
  const hasQuote = quote !== null;
  const prices = useTradePrices(hasQuote ? { inputMint: quote.inputMint, outputMint: quote.outputMint } : null);
  const pool = useMainPool(hasQuote ? buyToken.mint : null);
  const own = useOwnTokenCost(hasQuote ? wallet : null, buyToken.mint);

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

  return { prices, pool, cost, liquidity, own };
}
