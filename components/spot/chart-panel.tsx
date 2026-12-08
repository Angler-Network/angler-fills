import { CoingeckoAttribution } from "@/components/attribution/coingecko-attribution";
import { PoolChart } from "@/components/chart/pool-chart";
import type { QueryState } from "@/hooks/use-api-query";
import type { Candle, OhlcvTimeframe } from "@/lib/coingecko/ohlcv";
import type { PoolView } from "@/lib/spot/api";
import { toChartCandles } from "@/lib/spot/chart-data";
import { formatTokenPrice } from "@/lib/spot/format";
import { SPOT_INTERVALS } from "@/lib/spot/intervals";
import { tokenPriceUsd } from "@/lib/spot/pools";
import { IntervalButtons } from "./interval-buttons";
import { QueryNote } from "./query-note";

type ChartPanelProps = {
  /** The pool the candles belong to. */
  pool: PoolView | undefined;
  /** The pools request, to say why there is no pool to draw. */
  pools: QueryState<PoolView[]>;
  /** The token on screen: the chart shows its side of the pool. */
  token: { mint: string; symbol: string };
  /** Says why the shown pool is not the one asked for. */
  notice: string | undefined;
  timeframe: OhlcvTimeframe;
  onTimeframeChange: (timeframe: OhlcvTimeframe) => void;
  candles: QueryState<Candle[]>;
};

function NoPoolNote({ pools }: { pools: QueryState<PoolView[]> }) {
  if (pools.status === "error") return <QueryNote tone="error">{pools.message}</QueryNote>;
  if (pools.status === "ready")
    return <QueryNote>Coingecko lists no pool for this token, so there is no chart.</QueryNote>;
  return <QueryNote>Loading pools…</QueryNote>;
}

export function ChartPanel({ pool, pools, token, notice, timeframe, onTimeframeChange, candles }: ChartPanelProps) {
  const chartCandles = candles.status === "ready" ? toChartCandles(candles.data) : [];

  return (
    <section className="flex flex-col gap-3 rounded-card bg-app-card p-4" aria-label="Price chart">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-title text-app-ink">{pool?.name ?? "Price"}</h2>
          {pool && (
            <p className="text-label text-app-muted">
              {pool.dex?.name ?? "Unknown venue"} · {token.symbol} {formatTokenPrice(tokenPriceUsd(pool, token.mint))}
            </p>
          )}
        </div>
        <IntervalButtons intervals={SPOT_INTERVALS} value={timeframe} onChange={onTimeframeChange} />
      </div>
      {notice && <QueryNote>{notice}</QueryNote>}
      <div className="h-80">
        {!pool && <NoPoolNote pools={pools} />}
        {pool && candles.status === "error" && <QueryNote tone="error">{candles.message}</QueryNote>}
        {pool && (candles.status === "loading" || candles.status === "idle") && <QueryNote>Loading candles…</QueryNote>}
        {pool && candles.status === "ready" && chartCandles.length === 0 && (
          <QueryNote>This pool has no candles yet.</QueryNote>
        )}
        {chartCandles.length > 0 && <PoolChart candles={chartCandles} />}
      </div>
      <CoingeckoAttribution subject="Pool candles" />
    </section>
  );
}
