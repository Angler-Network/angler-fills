"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { SwapCard } from "@/components/swap/swap-card";
import { usePoolCandles } from "@/hooks/use-pool-candles";
import { useTokenPools } from "@/hooks/use-token-pools";
import { useTokenSearch } from "@/hooks/use-token-search";
import type { OhlcvTimeframe } from "@/lib/coingecko/ohlcv";
import type { PoolView } from "@/lib/spot/api";
import { DEFAULT_TIMEFRAME } from "@/lib/spot/intervals";
import { selectPool, tokenSymbol } from "@/lib/spot/pools";
import type { SwapToken } from "@/lib/solana/tokens";
import { ChartPanel } from "./chart-panel";
import { PoolsPanel } from "./pools-panel";
import { TokenSearch } from "./token-search";

type SpotScreenProps = {
  /** The token on screen, from the URL. The page remounts this component when it changes. */
  token: SwapToken;
  /** The pool named in the URL, shown first when the token has it. */
  initialPoolAddress: string | undefined;
  sellTokens: readonly SwapToken[];
  demoMode: boolean;
  quoteMaxAgeSeconds: number;
};

/** The spot screen: search, the token's pools, one pool's candles and the swap card. */
export function SpotScreen({ token, initialPoolAddress, sellTokens, demoMode, quoteMaxAgeSeconds }: SpotScreenProps) {
  const router = useRouter();
  const search = useTokenSearch();
  const pools = useTokenPools(token.mint);
  const [chosenPoolAddress, setChosenPoolAddress] = useState<string>();
  const [timeframe, setTimeframe] = useState<OhlcvTimeframe>(DEFAULT_TIMEFRAME);

  const poolList = pools.status === "ready" ? pools.data : [];
  const pool = selectPool(poolList, chosenPoolAddress, initialPoolAddress);
  const candles = usePoolCandles(pool?.address, timeframe);
  const symbol = tokenSymbol(poolList, token.mint) ?? token.symbol;

  function openFromSearch(result: PoolView) {
    search.setText("");
    if (result.baseToken.address === token.mint) {
      setChosenPoolAddress(result.address);
      return;
    }
    router.push(`/?${new URLSearchParams({ token: result.baseToken.address, pool: result.address })}`);
  }

  return (
    <div className="flex flex-col gap-4">
      <TokenSearch
        text={search.text}
        onTextChange={search.setText}
        results={search.results}
        onSelect={openFromSearch}
      />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="flex min-w-0 flex-col gap-4">
          <ChartPanel pool={pool} timeframe={timeframe} onTimeframeChange={setTimeframe} candles={candles} />
          <PoolsPanel
            pools={pools}
            selectedAddress={pool?.address}
            onSelect={(next) => setChosenPoolAddress(next.address)}
          />
        </div>
        <SwapCard
          buyToken={{ ...token, symbol }}
          sellTokens={sellTokens}
          demoMode={demoMode}
          quoteMaxAgeSeconds={quoteMaxAgeSeconds}
        />
      </div>
    </div>
  );
}
