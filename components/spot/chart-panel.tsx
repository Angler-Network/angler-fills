import type { QueryState } from "@/hooks/use-api-query";
import { CoingeckoAttribution } from "@/components/attribution/coingecko-attribution";
import { PoolChart } from "@/components/chart/pool-chart";
import type { Candle, OhlcvTimeframe } from "@/lib/coingecko/ohlcv";
import type { PoolView } from "@/lib/spot/api";
import { toChartCandles } from "@/lib/spot/chart-data";
import { formatTokenPrice } from "@/lib/spot/format";
import { SPOT_INTERVALS } from "@/lib/spot/intervals";
import { IntervalButtons } from "./interval-buttons";
import { QueryNote } from "./query-note";

type ChartPanelProps = {
  /** The pool the candles belong to. */
  pool: PoolView | undefined;
  timeframe: OhlcvTimeframe;
  onTimeframeChange: (timeframe: OhlcvTimeframe) => void;
  candles: QueryState<Candle[]>;
};

export function ChartPanel({ pool, timeframe, onTimeframeChange, candles }: ChartPanelProps) {
  const chartCandles = candles.status === "ready" ? toChartCandles(candles.data) : [];

  return (
    <section className="flex flex-col gap-3 rounded-card bg-app-card p-4" aria-label="Price chart">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-title text-app-ink">{pool?.name ?? "Price"}</h2>
          {pool && (
            <p className="text-label text-app-muted">
              {pool.dex?.name ?? "Unknown venue"} · {pool.baseToken.symbol} {formatTokenPrice(pool.baseTokenPriceUsd)}
            </p>
          )}
        </div>
        <IntervalButtons intervals={SPOT_INTERVALS} value={timeframe} onChange={onTimeframeChange} />
      </div>
      <div className="h-80">
        {candles.status === "error" && <QueryNote tone="error">{candles.message}</QueryNote>}
        {(candles.status === "loading" || (candles.status === "idle" && pool)) && (
          <QueryNote>Loading candles…</QueryNote>
        )}
        {candles.status === "ready" && chartCandles.length === 0 && (
          <QueryNote>This pool has no candles yet.</QueryNote>
        )}
        {chartCandles.length > 0 && <PoolChart candles={chartCandles} />}
      </div>
      <CoingeckoAttribution subject="Pool candles" />
    </section>
  );
}
