"use client";

import { useMemo } from "react";
import { Badge } from "@/components/ui/badge";
import { SourceChip } from "@/components/ui/source-chip";
import { PoolChart } from "@/components/chart/pool-chart";
import type { QueryState } from "@/hooks/use-api-query";
import type { OhlcvTimeframe } from "@/lib/coingecko/endpoints/ohlcv";
import { PROVIDERS } from "@/lib/shared/links";
import type { Provenance } from "@/lib/shared/provenance";
import { formatUtcMinute } from "@/lib/shared/format-time";
import type { CandlesAnswer, PoolsAnswer, PoolView } from "@/lib/spot/api";
import { type ChartCandle, toChartCandles } from "@/lib/spot/chart/chart-data";
import { candlesInWalletUnits } from "@/lib/spot/pools/scaled-pools";
import { formatTokenPrice } from "@/lib/shared/format";
import { SPOT_INTERVALS } from "@/lib/spot/chart/intervals";
import { isThinPool, tokenPriceUsd } from "@/lib/spot/pools/pools";
import { staleCandleMinutes } from "@/lib/spot/chart/stale-candle";
import { IntervalButtons } from "./interval-buttons";
import { Notice } from "@/components/ui/notice";
import { StateFrame } from "@/components/ui/state-frame";
import { ChartCandlestick } from "lucide-react";
import { RetryNotice } from "@/components/spot/retry-notice";
import { Card } from "@/components/ui/card";

type ChartPanelProps = {
  /** The pool the candles belong to. */
  pool: PoolView | undefined;
  /** The pools request, to say why there is no pool to draw and where the price was read. */
  pools: QueryState<PoolsAnswer>;
  /** Where and when the shown pool's price was read: the answer the pool came from (the pool list or a search). */
  priceProvenance: Provenance | undefined;
  /** The token on screen: the chart shows its side of the pool. */
  token: { mint: string; symbol: string };
  /** Says why the shown pool is not the one asked for. */
  notice: string | undefined;
  timeframe: OhlcvTimeframe;
  onTimeframeChange: (timeframe: OhlcvTimeframe) => void;
  candles: QueryState<CandlesAnswer>;
};

const NO_CANDLES: readonly ChartCandle[] = [];

function NoPoolNote({ pools }: { pools: QueryState<PoolsAnswer> }) {
  if (pools.status === "error") return <RetryNotice message={pools.message} onRetry={pools.retry} />;
  if (pools.status === "ready") {
    return (
      <StateFrame compact icon={ChartCandlestick} heading="h3" title="No chart">
        Coingecko lists no pool for this token, so there is no chart.
      </StateFrame>
    );
  }
  return <Notice>Loading the pool of this token, then its candles…</Notice>;
}

/** Why the chart cannot be shown right now: a note that covers it. `null` when it can, or while it loads. */
function blockingNote(
  pool: PoolView | undefined,
  pools: QueryState<PoolsAnswer>,
  candles: QueryState<CandlesAnswer>,
  candleCount: number,
) {
  if (!pool) return <NoPoolNote pools={pools} />;
  if (candles.status === "error") return <RetryNotice message={candles.message} onRetry={candles.retry} />;
  if (candles.status === "ready" && candleCount === 0) {
    return (
      <StateFrame compact icon={ChartCandlestick} heading="h3" title="No candles yet">
        This pool has no candles yet.
      </StateFrame>
    );
  }
  return null;
}

/** What the candles are: how many, of which width, and the time of the last one, which is the price tag of the chart. */
function candleDetail(
  candles: readonly ChartCandle[],
  intervalLabel: string,
  staleMinutes: number | null,
): string | undefined {
  const last = candles.at(-1);
  if (last === undefined) return undefined;
  const age = staleMinutes === null ? "" : `, ${staleMinutes} min before the read`;
  return `${candles.length} ${intervalLabel} candles, last ${formatUtcMinute(last.time)}${age}`;
}

export function ChartPanel({
  pool,
  pools,
  priceProvenance,
  token,
  notice,
  timeframe,
  onTimeframeChange,
  candles,
}: ChartPanelProps) {
  const chartCandles = useMemo(
    () =>
      candles.status === "ready"
        ? toChartCandles(candlesInWalletUnits(candles.data.candles, pool?.scaledUi))
        : NO_CANDLES,
    [candles, pool?.scaledUi],
  );
  const intervalLabel = SPOT_INTERVALS.find((interval) => interval.timeframe === timeframe)?.label ?? timeframe;
  const blocking = blockingNote(pool, pools, candles, chartCandles.length);
  // Mounted while pools load too, so a token change keeps the widget. Not drawn when the token has no pool to draw.
  const poolsPending = pools.status === "idle" || pools.status === "loading";
  const loading = pool && !blocking && (candles.status === "loading" || candles.status === "idle");
  const newest = chartCandles.at(-1);
  const staleMinutes =
    candles.status === "ready" && newest !== undefined
      ? staleCandleMinutes(newest.time, candles.data.provenance.readAt, candles.data.staleAfterSeconds)
      : null;
  const thin = pool !== undefined && pools.status === "ready" && isThinPool(pool, pools.data.thinPoolLiquidityUsd);

  return (
    <Card label="Price chart">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-setting-title text-app-ink">{pool?.name ?? "Price"}</h2>
          {pool && (
            <p className="flex flex-wrap items-center gap-2 text-caption text-app-muted">
              <span>
                {pool.dex?.name ?? "Unknown venue"} · {token.symbol} {formatTokenPrice(tokenPriceUsd(pool, token.mint))}
              </span>
              {thin && (
                <Badge
                  tone="bad"
                  title="Coingecko lists less liquidity in this pool than the limit: its price moves with a small trade."
                >
                  Thin pool
                </Badge>
              )}
              {staleMinutes !== null && (
                <Badge
                  tone="warn"
                  title={`The newest ${intervalLabel} candle is ${staleMinutes} min older than the time the candles were read: the pool has not traded since, so its last close is not the price of now.`}
                >
                  Stale
                </Badge>
              )}
            </p>
          )}
          {pool && priceProvenance !== undefined && (
            <SourceChip subject="Price" provider={PROVIDERS.coingecko} provenance={priceProvenance} />
          )}
        </div>
        <IntervalButtons intervals={SPOT_INTERVALS} value={timeframe} onChange={onTimeframeChange} />
      </div>
      {notice && <Notice>{notice}</Notice>}
      <div className="relative h-80">
        {(pool || poolsPending) && (
          <PoolChart candles={chartCandles} intervalLabel={intervalLabel} loading={poolsPending || Boolean(loading)} />
        )}
        {blocking && (
          <div className="absolute inset-0 flex items-center justify-center bg-app-card px-6 text-center">
            {blocking}
          </div>
        )}
        {loading && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="rounded-inset bg-app-card/90 px-3 py-2">
              <Notice>Loading candles…</Notice>
            </div>
          </div>
        )}
      </div>
      {candles.status === "ready" && (
        <SourceChip
          subject="Candles"
          provider={PROVIDERS.coingecko}
          provenance={candles.data.provenance}
          detail={candleDetail(chartCandles, intervalLabel, staleMinutes)}
        />
      )}
    </Card>
  );
}
