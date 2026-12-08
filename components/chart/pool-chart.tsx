"use client";

import { CandlestickSeries, createChart, type IChartApi, type ISeriesApi, type UTCTimestamp } from "lightweight-charts";
import { useEffect, useRef } from "react";
import { type ChartCandle, pricePrecision } from "@/lib/spot/chart-data";
import { themeColor } from "./theme-color";

type PoolChartProps = {
  candles: readonly ChartCandle[];
};

const HAIRLINE_ALPHA = 0.6;
const PRICE_SCALE_MARGINS = { top: 0.08, bottom: 0.08 };

/** Candles of one pool on lightweight-charts, in the theme's colors. Created once, fed on every change. */
export function PoolChart({ candles }: PoolChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const handles = useRef<{ chart: IChartApi; series: ISeriesApi<"Candlestick"> } | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const chart = createChart(container, {
      autoSize: true,
      layout: { background: { color: "transparent" }, textColor: themeColor("--app-muted"), fontFamily: "inherit" },
      grid: { vertLines: { visible: false }, horzLines: { color: themeColor("--app-hairline", HAIRLINE_ALPHA) } },
      rightPriceScale: { borderVisible: false, scaleMargins: PRICE_SCALE_MARGINS },
      timeScale: { borderVisible: false, timeVisible: true },
    });
    const up = themeColor("--app-up");
    const down = themeColor("--app-down");
    const series = chart.addSeries(CandlestickSeries, {
      upColor: up,
      downColor: down,
      wickUpColor: up,
      wickDownColor: down,
      borderVisible: false,
      priceLineVisible: false,
    });
    handles.current = { chart, series };
    return () => {
      handles.current = null;
      chart.remove();
    };
  }, []);

  useEffect(() => {
    const current = handles.current;
    if (!current) return;
    const precision = pricePrecision(candles);
    current.series.applyOptions({ priceFormat: { type: "price", precision, minMove: 10 ** -precision } });
    current.series.setData(candles.map((candle) => ({ ...candle, time: candle.time as UTCTimestamp })));
    current.chart.timeScale().fitContent();
  }, [candles]);

  return (
    <div
      ref={containerRef}
      className="h-full w-full"
      role="group"
      aria-label="Pool price candles"
      data-candles={candles.length}
    />
  );
}
