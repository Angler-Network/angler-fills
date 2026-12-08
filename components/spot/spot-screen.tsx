"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PageIntro } from "@/components/ui/page-intro";
import { SwapCard } from "@/components/swap/swap-card";
import { ModeBadge } from "@/components/ui/mode-badge";
import { usePoolCandles } from "@/hooks/use-pool-candles";
import { useTokenPools } from "@/hooks/use-token-pools";
import { useTokenSearch } from "@/hooks/use-token-search";
import type { OhlcvTimeframe } from "@/lib/coingecko/ohlcv";
import type { Provenance } from "@/lib/provenance";
import type { PoolView } from "@/lib/spot/api";
import { DEFAULT_TIMEFRAME } from "@/lib/spot/intervals";
import { poolHasToken, selectPool, tokenSide, tokenSymbol } from "@/lib/spot/pools";
import type { SwapToken } from "@/lib/solana/tokens";
import { ChartPanel } from "./chart-panel";
import { PoolsPanel } from "./pools-panel";
import { ScaledTokenNote } from "./scaled-token-note";
import { TokenSearch } from "./token-search";

type SpotScreenProps = {
  /** The token on screen, from the URL. The page remounts this component when it changes. */
  token: SwapToken;
  /** The pool named in the URL, shown first when the token has it. */
  initialPoolAddress: string | undefined;
  sellTokens: readonly SwapToken[];
  demoMode: boolean;
  quoteMaxAgeSeconds: number;
  /** Addresses of the quote assets, for the swap card. */
  quoteAssets: readonly string[];
};

/** The spot screen: search, the token's pools, one pool's candles and the swap card. */
export function SpotScreen({
  token,
  initialPoolAddress,
  sellTokens,
  demoMode,
  quoteMaxAgeSeconds,
  quoteAssets,
}: SpotScreenProps) {
  const router = useRouter();
  const search = useTokenSearch();
  const pools = useTokenPools(token.mint);
  // The pool the user picked, with the provenance of the answer it came from: a search result is not a pool-list row.
  const [picked, setPicked] = useState<{ pool: PoolView; provenance: Provenance }>();
  const [timeframe, setTimeframe] = useState<OhlcvTimeframe>(DEFAULT_TIMEFRAME);

  const poolList = pools.status === "ready" ? pools.data.pools : [];
  const { pool, notice } = selectPool(poolList, token.mint, picked?.pool, initialPoolAddress);
  const poolsProvenance = pools.status === "ready" ? pools.data.provenance : undefined;
  const priceProvenance = picked?.provenance ?? poolsProvenance;
  const candles = usePoolCandles({
    poolAddress: pool?.address,
    timeframe,
    side: pool ? tokenSide(pool, token.mint) : "base",
  });
  const symbol = tokenSymbol(poolList, token.mint) ?? token.symbol;

  function openFromSearch(result: PoolView) {
    search.setText("");
    // A pool of this token is charted even when the list did not load it. Another token's pool opens that token.
    if (poolHasToken(result, token.mint)) {
      if (search.results.status === "ready") setPicked({ pool: result, provenance: search.results.data.provenance });
      return;
    }
    router.push(`/?${new URLSearchParams({ token: result.baseToken.address, pool: result.address })}`);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <h1 className="text-title text-app-ink">Spot</h1>
        <ModeBadge demoMode={demoMode} />
      </div>
      <PageIntro>
        Angler Fills shows what a Solana swap really costs. Search a token, see its price and pools, and swap it with
        the expected cost in front of you.{" "}
        <Link href="/headline" className="underline underline-offset-2">
          Headline Orders
        </Link>{" "}
        trade on news, and the{" "}
        <Link href="/report" className="underline underline-offset-2">
          report
        </Link>{" "}
        shows how your past swaps went.
      </PageIntro>
      <TokenSearch
        text={search.text}
        onTextChange={search.setText}
        results={search.results}
        quoteAssets={quoteAssets}
        onSelect={openFromSearch}
      />
      {/* One column on a phone: the chart, the swap card, then the pools. From lg the card is a second column over both rows. */}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="flex min-w-0 flex-col gap-4 lg:col-start-1 lg:row-start-1">
          {token.scaledUi && <ScaledTokenNote symbol={symbol} scaledUi={token.scaledUi} />}
          <ChartPanel
            pool={pool}
            pools={pools}
            priceProvenance={priceProvenance}
            token={{ mint: token.mint, symbol }}
            notice={notice}
            timeframe={timeframe}
            onTimeframeChange={setTimeframe}
            candles={candles}
          />
        </div>
        <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <SwapCard
            buyToken={{ ...token, symbol }}
            sellTokens={sellTokens}
            demoMode={demoMode}
            quoteMaxAgeSeconds={quoteMaxAgeSeconds}
            quoteAssets={quoteAssets}
          />
        </div>
        <div className="min-w-0 lg:col-start-1 lg:row-start-2">
          <PoolsPanel
            pools={pools}
            selectedAddress={pool?.address}
            tokenAddress={token.mint}
            onSelect={(poolRow) => poolsProvenance && setPicked({ pool: poolRow, provenance: poolsProvenance })}
          />
        </div>
      </div>
    </div>
  );
}
