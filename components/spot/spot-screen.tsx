"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { RecordedTokens } from "@/components/spot/recorded-tokens";
import { SwapCard } from "@/components/swap/swap-card";
import type { QueryState } from "@/hooks/use-api-query";
import { useLiveQuery } from "@/hooks/use-live-query";
import { useTokenSearch } from "@/hooks/spot/use-token-search";
import type { RecordedToken } from "@/lib/coingecko/recording/manifest";
import { NO_RECORDING_TEXT } from "@/lib/coingecko/recording/no-recording";
import type { OhlcvTimeframe } from "@/lib/coingecko/endpoints/ohlcv";
import type { ReportScope } from "@/lib/pretrade/own-cost";
import type { Provenance } from "@/lib/shared/provenance";
import { MS_PER_SECOND } from "@/lib/shared/time";
import { multiplierAt, type ScaledUi } from "@/lib/solana/scaled-ui/scaled-ui";
import {
  type CandlesAnswer,
  candlesResponseSchema,
  candlesUrl,
  type PoolsAnswer,
  poolsResponseSchema,
  poolsUrl,
  type PoolView,
  poolRuleOfAnswer,
} from "@/lib/spot/api";
import { newestRead } from "@/lib/shared/async/stale-read";
import { DEFAULT_TIMEFRAME } from "@/lib/spot/chart/intervals";
import { poolHasToken, selectPool, tokenSide, tokenSymbol } from "@/lib/spot/pools/pools";
import type { SwapToken } from "@/lib/solana/tokens";
import { ChartPanel } from "./chart-panel";
import { PoolsPanel } from "./pools-panel";
import type { CostLevels } from "@/lib/pretrade/cost-level";
import { SpotIntro } from "./spot-intro";
import { TokenHeader } from "./token-header";
import { TokenSearch } from "./token-search";

const NO_POOLS_RULE = { maxLiquidityToVolume: "1", activeTradeShare: "1" };

type SpotScreenProps = {
  /** The token on screen, from the URL. The page remounts this component when it changes. */
  token: SwapToken;
  /** The pool named in the URL, shown first when the token has it. */
  initialPoolAddress: string | undefined;
  sellTokens: readonly SwapToken[];
  demoMode: boolean;
  /** The tokens the demo has data for. Empty outside demo mode. */
  recordedTokens: readonly RecordedToken[];
  reportScope: ReportScope;
  quoteMaxAgeSeconds: number;
  costLevels: CostLevels;
  /** The size of the reference quote the swap cost is measured against, in USD. */
  quoteReferenceUsd: string;
  /** Addresses of the quote assets, for the swap card. */
  quoteAssets: readonly string[];
  /** The mint of SOL and the lamports of it the swap card keeps for fees when it sells SOL. */
  solReserve: { mint: string; lamports: number };
};

const SYMBOLS = new Intl.ListFormat("en-GB", { style: "long", type: "conjunction" });

/** The message of a read the demo has no recording for, with the tokens it does have. */
function demoMissing<T>(state: QueryState<T>, recorded: readonly RecordedToken[]): QueryState<T> {
  if (state.status !== "error" || state.message !== NO_RECORDING_TEXT || recorded.length === 0) return state;
  return {
    status: "error",
    message: `Demo mode has recorded ${SYMBOLS.format(recorded.map((token) => token.symbol))} only. Run with COINGECKO_API_KEY for any token.`,
  };
}

type ScaledTokenNoteProps = {
  symbol: string;
  scaledUi: ScaledUi;
};

/**
 * Coingecko prices a Token-2022 scaled token per raw token in some pools and per wallet token in others, and says
 * which in neither. The pools route decides the unit of each pool against a Jupiter quote and converts the raw ones;
 * a pool whose unit it cannot decide keeps Coingecko's price and says so. The swap card converts its amounts.
 */
function ScaledTokenNote({ symbol, scaledUi }: ScaledTokenNoteProps) {
  const multiplier = multiplierAt(scaledUi, Date.parse(scaledUi.readAt) / MS_PER_SECOND);
  return (
    <p className="rounded-inset border border-app-hairline p-2.5 text-caption text-app-muted">
      {symbol} is a scaled token: your wallet shows its on-chain amount times {multiplier}. Coingecko prices some of its
      pools per on-chain token and others per wallet token. The prices below are in wallet units where the unit of the
      pool could be decided; a pool marked &quot;price as listed&quot; shows Coingecko&apos;s price as it is, in a unit
      the app could not tell. Liquidity and volume are USD and do not change. Multiplier from the mint&apos;s
      scaledUiAmountConfig extension, read {scaledUi.readAt.slice(0, 19)} UTC.
    </p>
  );
}

/** The spot screen: search, the token's pools, one pool's candles and the swap card. */
export function SpotScreen({
  token,
  initialPoolAddress,
  sellTokens,
  demoMode,
  recordedTokens,
  reportScope,
  quoteMaxAgeSeconds,
  costLevels,
  quoteReferenceUsd,
  quoteAssets,
  solReserve,
}: SpotScreenProps) {
  const router = useRouter();
  const search = useTokenSearch();
  const loadedPools = useLiveQuery(poolsUrl(token.mint), poolsResponseSchema);
  const pools = demoMissing(loadedPools, recordedTokens);
  // The pool the user picked, with the provenance of the answer it came from: a search result is not a pool-list row.
  const [picked, setPicked] = useState<{ pool: PoolView; provenance: Provenance }>();
  const [timeframe, setTimeframe] = useState<OhlcvTimeframe>(DEFAULT_TIMEFRAME);

  const poolList = pools.status === "ready" ? pools.data.pools : [];
  // The rule travels with the pools. With no pool there is nothing to rank, so the rule is never read.
  const rule = pools.status === "ready" ? poolRuleOfAnswer(pools.data) : NO_POOLS_RULE;
  const { pool, notice } = selectPool(poolList, token.mint, rule, picked?.pool, initialPoolAddress);
  const poolsProvenance = pools.status === "ready" ? pools.data.provenance : undefined;
  const priceProvenance = picked?.provenance ?? poolsProvenance;
  const candles = useLiveQuery(
    pool ? candlesUrl(pool.address, timeframe, tokenSide(pool, token.mint)) : null,
    candlesResponseSchema,
  );
  const symbol = tokenSymbol(poolList, token.mint) ?? token.symbol;
  const seen = (state: QueryState<PoolsAnswer | CandlesAnswer>) =>
    state.status === "ready" ? { provenance: state.data.provenance, receivedAt: state.receivedAt } : undefined;
  const newest = newestRead([seen(pools), seen(candles)]);
  const refreshing =
    (pools.status === "ready" && pools.refreshing === true) ||
    (candles.status === "ready" && candles.refreshing === true);

  function openToken(address: string) {
    router.push(`/swap?${new URLSearchParams({ token: address })}`);
  }

  function openFromSearch(result: PoolView) {
    search.setText("");
    // A pool of this token is charted even when the list did not load it. Another token's pool opens that token.
    if (poolHasToken(result, token.mint)) {
      if (search.results.status === "ready") setPicked({ pool: result, provenance: search.results.data.provenance });
      return;
    }
    router.push(`/swap?${new URLSearchParams({ token: result.baseToken.address, pool: result.address })}`);
  }

  return (
    <div className="flex flex-col gap-4">
      <SpotIntro demoMode={demoMode} newestRead={newest} refreshing={refreshing} />
      <TokenSearch
        text={search.text}
        onTextChange={search.setText}
        results={demoMissing(search.results, recordedTokens)}
        quoteAssets={quoteAssets}
        onSelect={openFromSearch}
      />
      <RecordedTokens tokens={recordedTokens} onPick={openToken} />
      {/* One column on a phone: the chart, the swap card, then the pools. From lg the card is a second column over both rows;
          the second row takes the height the card adds, so the pools stay under the chart. */}
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,1fr)_24rem] lg:grid-rows-[auto_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-4 lg:col-start-1 lg:row-start-1">
          {token.scaledUi && <ScaledTokenNote symbol={symbol} scaledUi={token.scaledUi} />}
          <TokenHeader token={{ ...token, symbol }} pool={pool} provenance={priceProvenance} />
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
            token={{ ...token, symbol }}
            sellTokens={sellTokens}
            demoMode={demoMode}
            quoteMaxAgeSeconds={quoteMaxAgeSeconds}
            quoteAssets={quoteAssets}
            reportScope={reportScope}
            costLevels={costLevels}
            quoteReferenceUsd={quoteReferenceUsd}
            solReserve={solReserve}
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
